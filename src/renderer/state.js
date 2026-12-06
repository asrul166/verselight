/* Data bersama. Lagu selalu dirujuk lewat path file, bukan nomor urut,
   supaya antrean dan riwayat tetap benar saat folder atau isinya berubah. */
const $ = s => document.querySelector(s);
const fmt = t => { t = Math.max(0, t || 0); return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'); };

/* ikon garis (gaya Lucide), dipakai di elemen yang dibuat lewat JS */
const ICONS = {
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  queue: '<path d="M11 12H3M16 6H3M16 18H3M18 9v6M21 12h-6"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  note: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  play: '<path d="M8 5v14l11-7z"/>',
  shuffle: '<path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/>'
};
const icon = (name, cls = 's') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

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
