/* Status "Listening to Verselight" di profil Discord (Rich Presence).
   Bicara langsung ke aplikasi Discord di komputer ini lewat named pipe; tanpa internet, tanpa dependensi.
   Kalau Discord tidak berjalan, dicoba lagi berkala selama ada lagu yang diputar. */
const net = require('net');
const path = require('path');
const { randomUUID } = require('crypto');
const { readJson, updateJson, userFile } = require('./jsonfile');

// Application ID dari https://discord.com/developers/applications. Nama aplikasinya yang tampil
// sebagai "Listening to …". Kosong = fitur mati.
const CLIENT_ID = '1579281235186946088';
// Discord hanya menerima gambar dari URL publik; ikon diambil dari repo GitHub
const ICON = 'https://raw.githubusercontent.com/asrul166/verselight/master/assets/icon.png';
const LISTENING = 2; // ActivityType.Listening
const RETRY_MS = 20000;
const MIN_GAP_MS = 4000; // Discord membatasi ±5 pembaruan per 20 detik

let sock = null, ready = false, buf = Buffer.alloc(0);
let retryTimer = 0, sendTimer = 0, lastSentAt = 0;
let wanted = null;   // activity yang seharusnya tampil (null = kosong)
let wantedKey = '';  // kunci cover untuk `wanted`; dipakai saat hasil pencarian cover datang belakangan
let shown;           // activity yang terakhir dikirim (undefined = belum pernah)

const pipes = () => Array.from({ length: 10 }, (_, i) => process.platform === 'win32'
  ? `\\\\?\\pipe\\discord-ipc-${i}`
  : path.join(process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || '/tmp', `discord-ipc-${i}`));

/* ---------- protokol: [op int32LE][panjang int32LE][JSON] ---------- */
function frame(op, data) {
  const json = Buffer.from(JSON.stringify(data));
  const head = Buffer.alloc(8);
  head.writeInt32LE(op, 0); head.writeInt32LE(json.length, 4);
  return Buffer.concat([head, json]);
}

function onData(chunk) {
  buf = Buffer.concat([buf, chunk]);
  while (buf.length >= 8) {
    const op = buf.readInt32LE(0), len = buf.readInt32LE(4);
    if (buf.length < 8 + len) return;
    let msg = null;
    try { msg = JSON.parse(buf.subarray(8, 8 + len).toString()); } catch {}
    buf = buf.subarray(8 + len);
    if (op === 3) sock?.write(frame(4, msg)); // ping → pong
    else if (op === 2) { console.warn('Discord menutup koneksi:', msg?.message); sock?.destroy(); }
    else if (msg?.evt === 'READY') { ready = true; shown = undefined; schedule(); }
    else if (msg?.evt === 'ERROR') console.warn('Discord menolak status:', msg.data?.message);
  }
}

/* ---------- koneksi ---------- */
function tryPipe(name) {
  return new Promise(resolve => {
    const s = net.createConnection(name);
    s.once('connect', () => { s.removeAllListeners('error'); resolve(s); });
    s.once('error', () => resolve(null));
  });
}

let connecting = false;
async function connect() {
  if (!CLIENT_ID || sock || connecting) return;
  connecting = true;
  let s = null;
  for (const name of pipes()) if ((s = await tryPipe(name))) break;
  connecting = false;
  if (!s) return retryLater();
  sock = s; ready = false; buf = Buffer.alloc(0);
  s.on('data', onData);
  s.on('error', () => {});
  s.on('close', () => { sock = null; ready = false; retryLater(); });
  s.write(frame(0, { v: 1, client_id: CLIENT_ID }));
}

function retryLater() {
  clearTimeout(retryTimer);
  retryTimer = setTimeout(() => { retryTimer = 0; if (wanted) connect(); }, RETRY_MS); // tidak ada yang diputar = tidak usah mencoba
}

/* ---------- activity ---------- */
// Discord menolak teks < 2 atau > 128 karakter
const text = (s) => { s = String(s || '').trim().slice(0, 128); return s.length < 2 ? s.padEnd(2, '⠀') : s; };

/* ---------- cover album dari iTunes Search API ----------
   Discord hanya menampilkan gambar dari URL publik, jadi cover lokal tidak bisa dipakai.
   Dicari per artis + album (satu album cukup sekali), hasilnya di-cache di discord-covers.json. */
const COVERS_FILE = () => userFile('discord-covers.json');
const MISS_RETRY_MS = 7 * 864e5;   // album yang tidak ketemu dicoba lagi seminggu kemudian
const FAIL_RETRY_MS = 10 * 60e3;   // gagal jaringan: jangan dicoba terus-menerus
let covers = null;                 // key -> { url: string|null, at }
const failedAt = new Map(), looking = new Set();

const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// nama yang isinya simbol saja (mis. album "÷") jangan sampai jadi kosong
const normName = (s) => norm(s) || String(s || '').replace(/\(.*?\)|\[.*?\]/g, '').trim().toLowerCase();
// "A, B", "A & B", "A feat. B" -> "a": artis utama saja yang dicocokkan
const mainArtist = (s) => norm(String(s || '').split(/,|&|;|\/|\bfeat\.?|\bft\.?|\bwith\b|\bx\b/i)[0]);
const coverKey = (st) => st.album ? `a:${mainArtist(st.artist)}|${normName(st.album)}` : `s:${mainArtist(st.artist)}|${normName(st.title)}`;

async function searchItunes(st) {
  const byAlbum = !!st.album, name = normName(byAlbum ? st.album : st.title), artist = mainArtist(st.artist);
  if (!name) return null;
  const q = new URLSearchParams({ term: [artist, name].filter(Boolean).join(' '), media: 'music', entity: byAlbum ? 'album' : 'song', limit: '15' });
  const res = await fetch('https://itunes.apple.com/search?' + q, { signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error('iTunes HTTP ' + res.status);
  const { results = [] } = await res.json();
  const score = (r) => {
    const ra = norm(r.artistName), rn = normName(byAlbum ? r.collectionName : r.trackName);
    // artis harus cocok, kalau tidak "Greatest Hits" siapa pun bisa terpilih
    if (artist ? !(ra.includes(artist) || (ra && artist.includes(ra))) : rn !== name) return 0;
    return rn === name ? 3 : rn.startsWith(name) || name.startsWith(rn) ? 2 : rn.includes(name) ? 1 : 0;
  };
  const best = results.map(r => [score(r), r]).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0])[0]?.[1];
  return best?.artworkUrl100?.replace(/\/\d+x\d+bb\./, '/600x600bb.') || null;
}

/* cover yang sudah diketahui (atau null); kalau belum, dicari di latar dan activity diperbarui begitu ketemu */
function knownCover(st) {
  const key = coverKey(st), hit = covers?.[key];
  if (hit && (hit.url || Date.now() - hit.at < MISS_RETRY_MS)) return hit.url;
  if (!looking.has(key) && !(Date.now() - (failedAt.get(key) || 0) < FAIL_RETRY_MS)) lookUp(key, st);
  return null;
}
async function lookUp(key, st) {
  looking.add(key);
  try {
    covers ??= await readJson(COVERS_FILE(), {});
    let url = covers[key]?.url;
    if (url === undefined || (!url && Date.now() - covers[key].at >= MISS_RETRY_MS)) {
      url = await searchItunes(st);
      covers[key] = { url, at: Date.now() };
      updateJson(COVERS_FILE(), { [key]: covers[key] }).catch(() => {});
    }
    if (url && wanted && wantedKey === key) { wanted = withCover(wanted, url, st); schedule(); }
  } catch (err) {
    failedAt.set(key, Date.now());
    console.warn('Cover Discord tidak bisa dicari:', err.message);
  } finally { looking.delete(key); }
}

function withCover(act, url, st) {
  return { ...act, assets: { large_image: url, large_text: text(st.album || st.title), small_image: ICON, small_text: 'Verselight' } };
}

function activityOf(st) {
  if (!st?.hasTrack || !st.playing) return null;
  const rate = st.rate > 0 ? st.rate : 1;
  let act = {
    type: LISTENING,
    details: text(st.title),                       // baris pertama, tebal
    state: text(st.artist || 'Artis tidak diketahui'), // baris kedua, lebih kecil
    assets: { large_image: ICON, large_text: 'Verselight' },
    instance: false
  };
  if (st.discordCover) { const url = knownCover(st); if (url) act = withCover(act, url, st); }
  if (st.duration > 0) { // bilah progres: waktu mulai & selesai "seolah" diputar dari awal
    const start = Date.now() - (st.position || 0) * 1000 / rate;
    act.timestamps = { start: Math.round(start), end: Math.round(start + st.duration * 1000 / rate) };
  }
  return act;
}

// pergeseran waktu kecil (pembulatan, jeda kirim) tidak perlu dikirim ulang
function sameAsShown(act) {
  if (shown === undefined) return false;
  if (!act || !shown) return act === shown;
  const a = act.timestamps?.start || 0, b = shown.timestamps?.start || 0;
  return act.details === shown.details && act.state === shown.state && act.assets.large_image === shown.assets.large_image
    && Math.abs(a - b) < 2500
    && (act.timestamps?.end || 0) - a === (shown.timestamps?.end || 0) - b;
}

function send() {
  sendTimer = 0;
  if (!ready || sameAsShown(wanted)) return;
  lastSentAt = Date.now();
  shown = wanted;
  sock.write(frame(1, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, ...(wanted ? { activity: wanted } : {}) }, nonce: randomUUID() }));
}

function schedule() {
  if (sendTimer) return; // pembaruan beruntun (seek, ganti lagu cepat) digabung jadi satu
  sendTimer = setTimeout(send, Math.max(800, lastSentAt + MIN_GAP_MS - Date.now()));
}

function update(st) {
  if (!CLIENT_ID) return;
  wanted = activityOf(st);
  wantedKey = wanted && st.discordCover ? coverKey(st) : '';
  if (!sock) { if (wanted && !retryTimer) connect(); return; } // sedang menunggu percobaan ulang: biarkan
  schedule();
}

function register(ipcMain) {
  ipcMain.on('player-state', (_, st) => update(st));
}

module.exports = { register };
