const { app, ipcMain } = require('electron');
const library = require('./src/main/library');
const lyrics = require('./src/main/lyrics');
const covers = require('./src/main/covers');
const playlists = require('./src/main/playlists');
const thumbs = require('./src/main/thumbs');
const windows = require('./src/main/windows');
const discord = require('./src/main/discord');
const history = require('./src/main/history');

app.commandLine.appendSwitch('enable-features', 'HardwareMediaKeyHandling,MediaSessionService');
app.setAppUserModelId('local.lirikplayer');

// satu instance saja: membuka lagi cukup menampilkan jendela yang tersembunyi di tray
if (!app.requestSingleInstanceLock()) app.quit();
else {
  for (const m of [library, lyrics, covers, playlists, thumbs, windows, discord, history]) m.register(ipcMain);
  app.on('second-instance', windows.show);
  app.whenReady().then(windows.createWindow);
  app.on('window-all-closed', () => app.quit());
}
