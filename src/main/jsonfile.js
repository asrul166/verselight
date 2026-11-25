/* Baca/tulis berkas JSON di folder data aplikasi */
const fs = require('fs/promises');
const path = require('path');
const { app } = require('electron');

const userFile = (name) => path.join(app.getPath('userData'), name);
const readJson = async (file, fallback) => { try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch { return fallback; } };

// tulis ke file sementara dulu supaya data lama tidak rusak kalau aplikasi mati di tengah jalan
const pending = new Map(); // antrean per file, penulisan tidak saling menimpa
function writeJson(file, data) {
  const run = async () => {
    await fs.writeFile(file + '.tmp', JSON.stringify(data));
    await fs.rename(file + '.tmp', file);
  };
  const next = (pending.get(file) || Promise.resolve()).then(run, run);
  pending.set(file, next);
  return next;
}

module.exports = { userFile, readJson, writeJson };
