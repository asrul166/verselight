/* Jendela utama, mini player, ikon tray, dan tombol thumbnail taskbar */
const path = require('path');
const { app, BrowserWindow, Tray, Menu, nativeImage, screen } = require('electron');
const { readJson, updateJson, userFile } = require('./jsonfile');

const ROOT = path.join(__dirname, '..', '..');
const asset = (name) => path.join(ROOT, 'assets', name + '.png');
const icon = (name) => nativeImage.createFromPath(asset(name));
const MIN = [760, 520], MINI = [420, 224];
// title bar menyatu dengan latar; tombol jendela digambar Windows di atasnya
const BAR = { color: '#00000000', symbolColor: '#f5f3ff' };
const BAR_H = 40, BAR_H_MINI = 32;

let win = null, tray = null, quitting = false, closeToTray = false;
let normal = null; // ukuran sebelum mode mini
let restored = null; // { asked, got }: di skala layar pecahan, ukuran hasil bisa beda 1-2px
const near = (a, b) => ['x', 'y', 'width', 'height'].every(k => Math.abs(a[k] - b[k]) <= 2);
let now = { playing: false, hasTrack: false, title: '', artist: '' };

const cfgFile = () => userFile('config.json');
const command = (name) => win?.webContents.send('command', name);

function show() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
}

/* ---------- tray & taskbar mengikuti keadaan pemutar ---------- */
function updateTray() {
  if (!tray) return;
  const label = now.hasTrack ? [now.title, now.artist].filter(Boolean).join(' · ') : "Verselight";
  tray.setToolTip(label.slice(0, 120));
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: label.slice(0, 60).replace(/&/g, '&&'), enabled: false },
    { type: 'separator' },
    { label: now.playing ? 'Jeda' : 'Putar', click: () => command('toggle') },
    { label: 'Sebelumnya', click: () => command('prev') },
    { label: 'Berikutnya', click: () => command('next') },
    { type: 'separator' },
    { label: 'Tampilkan', click: show },
    { label: 'Tombol tutup menyembunyikan ke tray', type: 'checkbox', checked: closeToTray, click: (item) => setCloseToTray(item.checked) },
    { label: 'Keluar', click: () => app.quit() }
  ]));
}

function updateThumbar() {
  if (!win || process.platform !== 'win32') return;
  const flags = now.hasTrack ? ['enabled'] : ['disabled'];
  win.setThumbarButtons([
    { tooltip: 'Sebelumnya', icon: icon('prev'), flags, click: () => command('prev') },
    { tooltip: now.playing ? 'Jeda' : 'Putar', icon: icon(now.playing ? 'pause' : 'play'), flags, click: () => command('toggle') },
    { tooltip: 'Berikutnya', icon: icon('next'), flags, click: () => command('next') }
  ]);
}

async function setCloseToTray(on) {
  closeToTray = on;
  await updateJson(cfgFile(), { closeToTray: on });
  updateTray();
}

/* ---------- ukuran & posisi jendela diingat antar sesi ---------- */
let boundsTimer = 0;

function saveBounds() {
  clearTimeout(boundsTimer); boundsTimer = 0;
  if (!win || win.isDestroyed()) return;
  let state = normal; // mode mini: yang disimpan ukuran jendela penuh
  if (!state) {
    // layar penuh & minimize tidak disimpan; event resize berikutnya akan menyimpan ukuran normal
    if (win.isFullScreen() || win.isMinimized()) return;
    let bounds = win.getNormalBounds();
    if (restored && near(bounds, restored.got)) bounds = restored.asked; // hindari membesar 1-2px tiap dibuka
    state = { bounds };
  }
  updateJson(cfgFile(), { window: state.bounds }) // jendela selalu dibuka maximize; ini ukuran saat di-restore
    .catch(err => console.warn('Gagal menyimpan ukuran jendela:', err.message));
}
const saveBoundsSoon = () => { clearTimeout(boundsTimer); boundsTimer = setTimeout(saveBounds, 500); };

/* posisi tersimpan dipakai hanya kalau bilah judulnya masih terlihat di salah satu layar */
function savedBounds(w) {
  if (!w || ![w.x, w.y, w.width, w.height].every(Number.isFinite)) return null;
  // config rusak (mis. tinggi puluhan ribu piksel) jangan dipakai mentah: batasi ke layar terbesar
  const displays = screen.getAllDisplays();
  const maxW = Math.max(...displays.map(d => d.workArea.width)), maxH = Math.max(...displays.map(d => d.workArea.height));
  const fit = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));
  const width = fit(w.width, MIN[0], Math.max(MIN[0], maxW)), height = fit(w.height, MIN[1], Math.max(MIN[1], maxH));
  const visible = displays.some(({ workArea: a }) =>
    w.x + width > a.x + 100 && w.x < a.x + a.width - 100 && w.y >= a.y - 16 && w.y < a.y + a.height - 48);
  return visible ? { x: Math.round(w.x), y: Math.round(w.y), width, height } : { width, height };
}

/* ---------- mini player: jendela yang sama, diperkecil dan selalu di atas ---------- */
function setMini(on) {
  if (!win || on === !!normal) return;
  if (on) {
    let bounds = win.getNormalBounds();
    // belum diubah pengguna: pakai ukuran yang diminta, supaya tidak membesar tiap bolak-balik
    if (restored && near(bounds, restored.got)) bounds = restored.asked;
    normal = { bounds, maximized: win.isMaximized() };
    if (win.isFullScreen()) win.setFullScreen(false);
    if (normal.maximized) win.unmaximize();
    win.setMinimumSize(...MINI);
    const area = screen.getDisplayMatching(win.getBounds()).workArea;
    win.setBounds({ x: area.x + area.width - MINI[0] - 16, y: area.y + area.height - MINI[1] - 16, width: MINI[0], height: MINI[1] });
    win.setMaximizable(false);
    win.setAlwaysOnTop(true, 'floating');
    win.setTitleBarOverlay({ ...BAR, height: BAR_H_MINI });
  } else {
    win.setAlwaysOnTop(false);
    win.setMaximizable(true);
    win.setTitleBarOverlay({ ...BAR, height: BAR_H });
    win.setBounds(normal.bounds);
    win.setMinimumSize(...MIN);
    restored = { asked: normal.bounds, got: win.getNormalBounds() };
    if (normal.maximized) win.maximize();
    normal = null;
  }
}

async function createWindow() {
  const cfg = await readJson(cfgFile(), {});
  closeToTray = !!cfg.closeToTray;
  const place = savedBounds(cfg.window) || { width: 1100, height: 720 };
  win = new BrowserWindow({
    ...place, minWidth: MIN[0], minHeight: MIN[1],
    backgroundColor: '#0d0b1c', autoHideMenuBar: true, icon: asset('icon'),
    titleBarStyle: 'hidden', titleBarOverlay: { ...BAR, height: BAR_H },
    webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true }
  });
  if ('x' in place) restored = { asked: place, got: win.getNormalBounds() };
  win.maximize(); // selalu dibuka memenuhi layar
  win.loadFile(path.join(ROOT, 'index.html'));
  for (const ev of ['resize', 'move', 'maximize', 'unmaximize']) win.on(ev, saveBoundsSoon);
  win.on('close', (e) => {
    if (boundsTimer) saveBounds();
    if (closeToTray && !quitting) { e.preventDefault(); win.hide(); }
  });
  win.on('closed', () => { win = null; });
  win.on('show', updateThumbar);
  win.webContents.on('did-finish-load', () => { setMini(false); updateThumbar(); });

  tray = new Tray(icon('tray'));
  tray.on('click', show);
  updateTray();
}

app.on('before-quit', () => { quitting = true; });

function register(ipcMain) {
  ipcMain.handle('set-mini', (_, on) => setMini(!!on));
  ipcMain.on('player-state', (_, state) => {
    const changed = ['playing', 'hasTrack', 'title', 'artist'].some(k => state[k] !== now[k]);
    now = state;
    if (changed) { updateTray(); updateThumbar(); } // seek saja tidak perlu membangun ulang menu tray
  });
}

module.exports = { register, createWindow, show };
