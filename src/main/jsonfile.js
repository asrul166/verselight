/* Baca/tulis berkas JSON di folder data aplikasi */
const fs = require('fs/promises');
const path = require('path');
const { app } = require('electron');

const userFile = (name) => path.join(app.getPath('userData'), name);
const readJson = async (file, fallback) => { try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch { return fallback; } };

// antrean per file: penulisan (dan baca-lalu-tulis) tidak saling menimpa
const pending = new Map();
function queue(file, run) {
  const next = (pending.get(file) || Promise.resolve()).then(run, run);
  pending.set(file, next);
  return next;
}

// tulis ke file sementara dulu supaya data lama tidak rusak kalau aplikasi mati di tengah jalan
async function save(file, data) {
  await fs.writeFile(file + '.tmp', JSON.stringify(data));
  await fs.rename(file + '.tmp', file);
}
const writeJson = (file, data) => queue(file, () => save(file, data));

/* gabungkan sebagian kunci ke objek JSON, tanpa menghapus kunci yang ditulis bagian lain */
const updateJson = (file, changes) => queue(file, async () => save(file, { ...(await readJson(file, {})), ...changes }));

module.exports = { userFile, readJson, writeJson, updateJson };
