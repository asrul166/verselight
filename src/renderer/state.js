/* Data bersama. Lagu selalu dirujuk lewat path file, bukan nomor urut,
   supaya antrean dan riwayat tetap benar saat folder atau isinya berubah. */
const $ = s => document.querySelector(s);
const fmt = t => { t = Math.max(0, t || 0); return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'); };

const store = {
  get(key, fallback = null) { try { const v = localStorage.getItem(key); return v === null ? fallback : v; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch {} },
  json(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
};

const state = {
  folder: null,
  tracks: [],
  byPath: new Map(),
  current: null,        // objek lagu yang sedang dipilih
  shuffle: false,
  repeat: store.get('repeat', 'all'),
  hist: [],             // path
  queue: store.json('queue', []),      // path, antrean buatan pengguna
  context: store.json('context', null), // daftar asal lagu; null = seluruh pustaka
  anchor: store.get('anchor', ''),      // posisi terakhir di konteks
  view: { tab: 'songs', key: null },
  bag: [],              // path, sisa urutan acak
  favs: new Set(store.json('favs', [])),
  favOnly: false
};

const isCurrent = path => state.current?.path === path;
let msgTimer;
const setMsg = m => {
  clearTimeout(msgTimer); $('#prog').textContent = m;
  if (m) msgTimer = setTimeout(() => { $('#prog').textContent = ''; }, 8000);
};
