const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const { pathToFileURL } = require('url');

const lrcPathOf = (f) => f.slice(0, f.length - path.extname(f).length) + '.lrc';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const EXT = new Set(['.mp3', '.m4a', '.flac', '.ogg', '.opus', '.wav']);
const cfgPath = () => path.join(app.getPath('userData'), 'config.json');
const loadCfg = async () => { try { return JSON.parse(await fs.readFile(cfgPath(), 'utf8')); } catch { return {}; } };
const saveCfg = (c) => fs.writeFile(cfgPath(), JSON.stringify(c));

let mmLib;
const mm = async () => (mmLib ||= await import('music-metadata')); // library ini ESM-only

async function walk(dir, out = []) {
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) await walk(p, out);
    else if (EXT.has(path.extname(e.name).toLowerCase())) out.push(p);
  }
  return out;
}

/* ---------- Cover custom: gambar dengan nama sama di samping lagu (Artis - Judul.jpg) ---------- */
const IMG = ['.jpg', '.jpeg', '.png', '.webp'];
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const baseOf = (f) => f.slice(0, f.length - path.extname(f).length);
async function findCover(file) {
  for (const ext of IMG) {
    try { return `data:${MIME[ext]};base64,${(await fs.readFile(baseOf(file) + ext)).toString('base64')}`; } catch {}
  }
  return null;
}
const clearCovers = (file) => Promise.all(IMG.map(e => fs.rm(baseOf(file) + e, { force: true })));

async function scan(dir) {
  const { parseFile } = await mm();
  const tracks = [];
  for (const f of await walk(dir)) {
    let title, artist, album;
    try {
      const m = await parseFile(f, { skipCovers: true, duration: false });
      title = m.common.title; artist = m.common.artist; album = m.common.album;
    } catch {}
    const hasLrc = await fs.access(lrcPathOf(f)).then(() => true, () => false);
    tracks.push({
      hasLrc,
      path: f,
      url: pathToFileURL(f).href,
      title: title || path.basename(f, path.extname(f)),
      artist: artist || '',
      album: album || ''
    });
  }
  return tracks.sort((a, b) => (a.artist + a.title).localeCompare(b.artist + b.title));
}


ipcMain.handle('init', async () => {
  const { folder } = await loadCfg();
  if (!folder) return null;
  try { return { folder, tracks: await scan(folder) }; } catch { return null; }
});

ipcMain.handle('pick', async () => {
  const r = await dialog.showOpenDialog({ properties: ['openDirectory'] });
  if (r.canceled) return null;
  const folder = r.filePaths[0];
  await saveCfg({ folder });
  return { folder, tracks: await scan(folder) };
});

ipcMain.handle('info', async (_, file) => {
  const { parseFile } = await mm();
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
});

async function fetchOne(file) {
  try {
    const { parseFile } = await mm();
    const m = await parseFile(file, { skipCovers: true });
    const artist = (m.common.artist || '').trim();
    const title = (m.common.title || path.basename(file, path.extname(file))).trim();
    const dur = m.format.duration || 0;
    const clean = title.replace(/\s*[\(\[].*?[\)\]]/g, '').trim() || title;
    const queries = [{ track_name: title, artist_name: artist }, { q: `${artist} ${clean}`.trim() }];
    for (const q of queries) {
      const qs = new URLSearchParams(Object.fromEntries(Object.entries(q).filter(([, v]) => v)));
      const res = await fetch('https://lrclib.net/api/search?' + qs, {
        headers: { 'User-Agent': 'LirikPlayer/1.0 (personal offline player)' },
        signal: AbortSignal.timeout(15000)
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const list = (await res.json()).filter(x =>
        !x.instrumental && (x.syncedLyrics || x.plainLyrics) && (!dur || Math.abs(x.duration - dur) <= 8));
      list.sort((a, b) => (!!b.syncedLyrics - !!a.syncedLyrics) || Math.abs(a.duration - dur) - Math.abs(b.duration - dur));
      if (list.length) {
        const best = list[0];
        const text = best.syncedLyrics || best.plainLyrics;
        await fs.writeFile(lrcPathOf(file), text, 'utf8');
        return { status: best.syncedLyrics ? 'ok' : 'plain', text };
      }
    }
    return { status: 'none' };
  } catch (err) {
    return { status: 'error', message: String(err.message || err) };
  }
}

let cancelFlag = false;
ipcMain.handle('fetch-lrc', (_, file) => fetchOne(file));
ipcMain.handle('cancel-fetch', () => { cancelFlag = true; });
ipcMain.handle('fetch-all', async (e, files) => {
  cancelFlag = false;
  let done = 0, found = 0, missing = 0, errs = 0, error = false;
  for (const f of files) {
    if (cancelFlag) break;
    if (await fs.access(lrcPathOf(f)).then(() => true, () => false)) { done++; continue; }
    const r = await fetchOne(f); done++;
    if (r.status === 'error') { if (++errs >= 3) { error = true; break; } } else errs = 0;
    const ok = r.status === 'ok' || r.status === 'plain';
    if (ok) found++; else if (r.status === 'none') missing++;
    e.sender.send('fetch-progress', { done, total: files.length, found, path: f, ok });
    await sleep(350); // jeda supaya tidak membebani server
  }
  return { found, missing, error, cancelled: cancelFlag };
});

ipcMain.handle('pick-cover', async () => {
  const r = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'Gambar', extensions: ['jpg', 'jpeg', 'png', 'webp'] }] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('set-cover', async (_, files, img) => {
  const ext = path.extname(img).toLowerCase();
  if (!IMG.includes(ext)) throw new Error('Format gambar tidak didukung');
  const buf = await fs.readFile(img); // dibaca dulu, supaya aman kalau sumbernya sama dengan tujuan
  for (const f of files) { await clearCovers(f); await fs.writeFile(baseOf(f) + ext, buf); }
});
ipcMain.handle('reset-cover', async (_, files) => { for (const f of files) await clearCovers(f); });

ipcMain.handle('save-lrc', (_, file, text) => fs.writeFile(lrcPathOf(file), text, 'utf8'));

app.commandLine.appendSwitch('enable-features', 'HardwareMediaKeyHandling,MediaSessionService');
app.whenReady().then(() => {
  const win = new BrowserWindow({
    width: 1100, height: 720, minWidth: 760, minHeight: 520,
    backgroundColor: '#16132a', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true }
  });
  win.loadFile('index.html');
});
app.on('window-all-closed', () => app.quit());
