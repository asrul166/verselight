/* Folder musik, pemindaian, dan informasi per lagu */
const fs = require('fs/promises');
const path = require('path');
const { pathToFileURL } = require('url');
const { app, dialog } = require('electron');
const { metadata } = require('./metadata');
const { lrcPathOf, exists } = require('./paths');
const { findCover } = require('./covers');

const EXT = new Set(['.mp3', '.m4a', '.flac', '.ogg', '.opus', '.wav']);
const cfgPath = () => path.join(app.getPath('userData'), 'config.json');
const loadCfg = async () => { try { return JSON.parse(await fs.readFile(cfgPath(), 'utf8')); } catch { return {}; } };
const saveCfg = (c) => fs.writeFile(cfgPath(), JSON.stringify(c));

async function walk(dir, out = []) {
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    // subfolder yang tidak bisa dibaca dilewati, sisanya tetap dipindai
    if (e.isDirectory()) await walk(p, out).catch(err => console.warn('Lewati', p, err.code));
    else if (EXT.has(path.extname(e.name).toLowerCase())) out.push(p);
  }
  return out;
}

async function scan(dir) {
  const { parseFile } = await metadata();
  const tracks = [];
  for (const f of await walk(dir)) {
    let title, artist, album;
    try {
      const m = await parseFile(f, { skipCovers: true, duration: false });
      title = m.common.title; artist = m.common.artist; album = m.common.album;
    } catch {}
    tracks.push({
      hasLrc: await exists(lrcPathOf(f)),
      path: f,
      url: pathToFileURL(f).href,
      title: title || path.basename(f, path.extname(f)),
      artist: artist || '',
      album: album || ''
    });
  }
  return tracks.sort((a, b) => (a.artist + a.title).localeCompare(b.artist + b.title));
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
  ipcMain.handle('init', async () => {
    const { folder } = await loadCfg();
    if (!folder) return null;
    try { return { folder, tracks: await scan(folder) }; } catch { return null; }
  });
  ipcMain.handle('pick', async () => {
    const r = await dialog.showOpenDialog({ properties: ['openDirectory'] });
    if (r.canceled) return null;
    const folder = r.filePaths[0];
    await saveCfg({ ...(await loadCfg()), folder });
    return { folder, tracks: await scan(folder) };
  });
  ipcMain.handle('info', (_, file) => info(file));
}

module.exports = { register };
