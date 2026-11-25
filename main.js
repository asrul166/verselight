const { app, ipcMain } = require('electron');
const library = require('./src/main/library');
const lyrics = require('./src/main/lyrics');
const covers = require('./src/main/covers');
const playlists = require('./src/main/playlists');
const thumbs = require('./src/main/thumbs');
const { createWindow } = require('./src/main/windows');

library.register(ipcMain);
lyrics.register(ipcMain);
covers.register(ipcMain);
playlists.register(ipcMain);
thumbs.register(ipcMain);

app.commandLine.appendSwitch('enable-features', 'HardwareMediaKeyHandling,MediaSessionService');
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
