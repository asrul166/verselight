/* Folder musik, pemindaian dengan cache, dan informasi per lagu */
const fs = require('fs/promises');
const path = require('path');
const { pathToFileURL } = require('url');
const { app, dialog } = require('electron');
const { metadata } = require('./metadata');
const { lrcPathOf } = require('./paths');
const { findCover } = require('./covers');
const { readJson, writeJson, userFile } = require('./jsonfile');

const EXT = new Set(['.mp3', '.m4a', '.flac', '.ogg', '.opus', '.wav']);
const CACHE_VERSION = 2; // naikkan kalau isi cache berubah bentuk
const cfgPath = () => userFile('config.json');
const cachePath = () => userFile('library.json');
const loadCfg = () => readJson(cfgPath(), {});

/* Kumpulkan file audio, sekalian catat .lrc yang ada (satu kali baca per folder) */
async function walk(dir, out = { audio: [], lrc: new Set() }) {
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    // subfolder yang tidak bisa dibaca dilewati, sisanya tetap dipindai
    if (e.isDirectory()) await walk(p, out).catch(err => console.warn('Lewati', p, err.code));
    else {
      const ext = path.extname(e.name).toLowerCase();
      if (EXT.has(ext)) out.audio.push(p);
      else if (ext === '.lrc') out.lrc.add(p.toLowerCase());
    }
  }
  return out;
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i]); }
  }));
  return out;
}

async function readCache(folder) {
  const c = await readJson(cachePath(), null);
  return c && c.version === CACHE_VERSION && c.folder === folder ? c.tracks : null;
}

/* Hanya file baru atau berubah (mtime/ukuran) yang metadatanya dibaca ulang */
async function scan(dir, cached = []) {
  const { parseFile } = await metadata();
  const known = new Map(cached.map(t => [t.path, t]));
  const { audio, lrc } = await walk(dir);
  const tracks = await mapLimit(audio, 8, async (f) => {
    let st;
    try { st = await fs.stat(f); } catch { return null; }
    const hasLrc = lrc.has(lrcPathOf(f).toLowerCase()); // selalu dicek ulang, tidak ikut mtime lagu
    const old = known.get(f);
    if (old && old.mtime === st.mtimeMs && old.size === st.size) return { ...old, hasLrc };
    let title, artist, album, track, disc;
    try {
      const m = await parseFile(f, { skipCovers: true, duration: false });
      title = m.common.title; artist = m.common.artist; album = m.common.album;
      track = m.common.track?.no; disc = m.common.disk?.no;
    } catch {}
    return {
      path: f,
      title: title || path.basename(f, path.extname(f)),
      artist: artist || '',
      album: album || '',
      track: track || 0,
      disc: disc || 0,
      hasLrc,
      mtime: st.mtimeMs,
      size: st.size
    };
  });
  return tracks.filter(Boolean).sort((a, b) =>
    (a.artist + a.title).localeCompare(b.artist + b.title) || a.path.localeCompare(b.path));
}

// url tidak disimpan di cache, dibuat saat dikirim ke UI
const present = (folder, tracks) => ({ folder, tracks: tracks.map(t => ({ ...t, url: pathToFileURL(t.path).href })) });
const signature = (tracks) => JSON.stringify(tracks.map(t => [t.path, t.mtime, t.size, t.hasLrc]));

/* Setiap pemindaian baru membatalkan hasil pemindaian yang lebih lama */
let generation = 0;

async function refresh(folder, cached) {
  const gen = ++generation;
  const tracks = await scan(folder, cached || []);
  if (gen !== generation) return null;
  const changed = !cached || signature(tracks) !== signature(cached);
  if (changed) await writeJson(cachePath(), { version: CACHE_VERSION, folder, tracks });
  return { changed, data: present(folder, tracks) };
}

async function info(file) {
  const { parseFile } = await metadata();
  let cover = null, embedded = '', lrc = '';
  try {
    const m = await parseFile(file);
    const pic = m.common.picture?.[0];
    if (pic) cover = `data:${pic.format};base64,${Buffer.from(pic.data).toString('base64')}`;
    const l = m.common.lyrics?.[0];
    embedded = typeof l === 'string' ? l : (l?.text || '');
  } catch {}
  try { lrc = await fs.readFile(lrcPathOf(file), 'utf8'); } catch {}
  const custom = await findCover(file); // gambar di samping lagu menang atas cover bawaan
  if (custom) cover = custom;
  return { cover, embedded, lrc, customCover: !!custom };
}

function register(ipcMain) {
  ipcMain.handle('init', async (e) => {
    const { folder } = await loadCfg();
    if (!folder) return null;
    try { await fs.access(folder); } catch { return null; }
    const cached = await readCache(folder);
    if (!cached) {
      try { return (await refresh(folder, null))?.data ?? null; } catch { return null; }
    }
    // tampilkan cache dulu, periksa perubahan di latar belakang
    setTimeout(() => {
      refresh(folder, cached)
        .then(r => { if (r?.changed && !e.sender.isDestroyed()) e.sender.send('library-updated', r.data); })
        .catch(err => console.warn('Gagal memeriksa folder:', err.message));
    }, 0);
    return present(folder, cached);
  });

  ipcMain.handle('pick', async () => {
    const r = await dialog.showOpenDialog({ properties: ['openDirectory'] });
    if (r.canceled) return null;
    const folder = r.filePaths[0];
    await writeJson(cfgPath(), { ...(await loadCfg()), folder });
    return (await refresh(folder, await readCache(folder)))?.data ?? null;
  });

  ipcMain.handle('rescan', async () => {
    const { folder } = await loadCfg();
    if (!folder) return null;
    return (await refresh(folder, null))?.data ?? null; // baca ulang semuanya
  });

  ipcMain.handle('info', (_, file) => info(file));
}

module.exports = { register };
