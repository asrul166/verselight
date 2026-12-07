/* Mencatat riwayat dengar (disimpan oleh proses utama) untuk laporan mingguan/bulanan/tahunan.
   Lama didengar dihitung dari waktu benar-benar memutar, bukan dari posisi lagu:
   seek tidak menambah lama didengar, jeda dan komputer sleep tidak ikut terhitung.
   Sesi < 5 detik dibuang; batas "terhitung diputar" ditentukan saat laporan dibuat. */
let listen = null; // { path, title, artist, album, t, ms, pos, dur, tick }

function finishListen(done) {
  const s = listen; listen = null;
  if (!s || s.ms < 5000) return;
  // crossfade memotong ujung lagu, jadi "selesai" = sampai 90% atau sisa ≤ 15 detik
  const finished = done ?? (s.dur > 0 && (s.pos >= s.dur * 0.9 || s.dur - s.pos <= 15));
  api.addHistory({ t: s.t, path: s.path, title: s.title, artist: s.artist, album: s.album,
    dur: s.dur, ms: s.ms, done: !!finished });
}

function tickListen() {
  const t = state.current; if (!t) return;
  if (listen && listen.path !== t.path) finishListen(); // lagu diganti (next, klik lagu lain, crossfade)
  const now = performance.now();
  if (!listen) {
    if (player.paused) return; // sesi dimulai saat benar-benar diputar
    listen = { path: t.path, title: t.title, artist: t.artist || '', album: t.album || '', t: Date.now(), ms: 0, pos: 0, dur: 0, tick: null };
  }
  // per tick: yang lebih kecil antara waktu nyata dan majunya posisi lagu.
  // Sleep/jendela beku: posisi tidak maju. Seek: waktu nyatanya kecil. Jendela di latar (tick jarang): tetap utuh.
  const pos = player.currentTime;
  if (listen.tick !== null) {
    const advanced = Math.max(0, pos - listen.pos) / (player.rate || 1) * 1000;
    listen.ms += Math.min(now - listen.tick, advanced + 100);
  }
  listen.tick = player.paused ? null : now;
  listen.pos = pos;
  listen.dur = player.duration || listen.dur;
}

for (const ev of ['play', 'timeupdate', 'pause']) player.on(ev, tickListen);
// 'pause' datang sebelum 'ended', jadi waktunya sudah tercatat. Sesi yang terbuka pasti lagu yang baru habis:
// lagu berikutnya baru memicu 'play' (asinkron) setelah handler ini.
player.on('ended', () => finishListen(true));
window.addEventListener('beforeunload', () => { tickListen(); finishListen(); });
