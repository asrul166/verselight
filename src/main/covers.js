/* Cover custom: gambar dengan nama sama di samping lagu (Artis - Judul.jpg) */
const fs = require('fs/promises');
const path = require('path');
const { dialog } = require('electron');
const { baseOf } = require('./paths');

const IMG = ['.jpg', '.jpeg', '.png', '.webp'];
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

async function findCover(file) {
  for (const ext of IMG) {
    try { return `data:${MIME[ext]};base64,${(await fs.readFile(baseOf(file) + ext)).toString('base64')}`; } catch {}
  }
  return null;
}
const clearCovers = (file) => Promise.all(IMG.map(e => fs.rm(baseOf(file) + e, { force: true })));

function register(ipcMain) {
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
}

module.exports = { register, findCover, IMG };
