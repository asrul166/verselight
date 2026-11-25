/* Playlist disimpan di folder data aplikasi: [{ id, name, tracks: [path] }] */
const fs = require('fs/promises');
const { userFile, writeJson } = require('./jsonfile');

const file = () => userFile('playlists.json');

async function load() {
  let text;
  try { text = await fs.readFile(file(), 'utf8'); } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
  try {
    const data = JSON.parse(text);
    if (Array.isArray(data)) return data;
  } catch {}
  // berkas rusak: simpan salinannya dulu supaya tidak hilang tertimpa
  await fs.copyFile(file(), file() + '.' + Date.now() + '.bak');
  return [];
}

function register(ipcMain) {
  ipcMain.handle('playlists-load', load);
  ipcMain.handle('playlists-save', (_, lists) => writeJson(file(), lists));
}

module.exports = { register };
