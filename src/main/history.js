/* Riwayat dengar untuk laporan mingguan, bulanan, dan tahunan.
   Satu file per bulan (history/2026-12.jsonl), satu baris JSON per sesi dengar:
   { t: mulai (epoch ms), path, title, artist, album, dur: durasi lagu (detik), ms: lama didengar, done: sampai selesai } */
const fs = require('fs');
const path = require('path');
const { userFile } = require('./jsonfile');

const MIN_MS = 5000;
const dir = () => userFile('history');
const fileFor = (t) => {
  const d = new Date(t);
  return path.join(dir(), `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}.jsonl`);
};
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v) => (Number.isFinite(v) && v >= 0 ? Math.round(v) : 0);

function add(rec) {
  if (!rec || typeof rec.path !== 'string' || !Number.isFinite(rec.t) || !(rec.ms >= MIN_MS)) return;
  const line = {
    t: num(rec.t), path: str(rec.path, 2000),
    title: str(rec.title, 300), artist: str(rec.artist, 300), album: str(rec.album, 300),
    dur: num(rec.dur), ms: num(rec.ms), done: !!rec.done
  };
  try {
    fs.mkdirSync(dir(), { recursive: true });
    // sinkron: sesi terakhir dikirim saat jendela ditutup, jangan sampai hilang karena aplikasi keburu keluar
    fs.appendFileSync(fileFor(line.t), JSON.stringify(line) + '\n');
  } catch (err) { console.warn('Gagal menyimpan riwayat dengar:', err.message); }
}

function register(ipcMain) {
  ipcMain.on('history-add', (_, rec) => add(rec));
}

module.exports = { register };
