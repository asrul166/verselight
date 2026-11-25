/* Jendela utama, mini player, ikon tray, dan tombol thumbnail taskbar */
const path = require('path');
const { app, BrowserWindow, Tray, Menu, nativeImage, screen } = require('electron');
const { readJson, writeJson, userFile } = require('./jsonfile');

const ROOT = path.join(__dirname, '..', '..');
const asset = (name) => path.join(ROOT, 'assets', name + '.png');
const icon = (name) => nativeImage.createFromPath(asset(name));
const MIN = [760, 520], MINI = [400, 190];

let win = null, tray = null, quitting = false, closeToTray = false;
let normal = null; // ukuran sebelum mode mini
let restored = null; // { asked, got }: di skala layar pecahan, ukuran hasil bisa beda 1-2px
const near = (a, b) => ['x', 'y', 'width', 'height'].every(k => Math.abs(a[k] - b[k]) <= 2);
let now = { playing: false, hasTrack: false, title: '', artist: '' };

const command = (name) => win?.webContents.send('command', name);

function show() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
}

/* ---------- tray & taskbar mengikuti keadaan pemutar ---------- */
function updateTray() {
  if (!tray) return;
  const label = now.hasTrack ? [now.title, now.artist].filter(Boolean).join(' · ') : "Accul's Musics";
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
  const file = userFile('config.json');
  await writeJson(file, { ...(await readJson(file, {})), closeToTray: on });
  updateTray();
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
  } else {
    win.setAlwaysOnTop(false);
    win.setMaximizable(true);
    win.setBounds(normal.bounds);
    win.setMinimumSize(...MIN);
    restored = { asked: normal.bounds, got: win.getNormalBounds() };
    if (normal.maximized) win.maximize();
    normal = null;
  }
}

async function createWindow() {
  ({ closeToTray = false } = await readJson(userFile('config.json'), {}));
  win = new BrowserWindow({
    width: 1100, height: 720, minWidth: MIN[0], minHeight: MIN[1],
    backgroundColor: '#16132a', autoHideMenuBar: true, icon: asset('icon'),
    webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true }
  });
  win.loadFile(path.join(ROOT, 'index.html'));
  win.on('close', (e) => {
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
  ipcMain.on('player-state', (_, state) => { now = state; updateTray(); updateThumbar(); });
}

module.exports = { register, createWindow, show };
