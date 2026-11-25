const { app, ipcMain } = require('electron');
const library = require('./src/main/library');
const lyrics = require('./src/main/lyrics');
const covers = require('./src/main/covers');
const { createWindow } = require('./src/main/windows');

library.register(ipcMain);
lyrics.register(ipcMain);
covers.register(ipcMain);

app.commandLine.appendSwitch('enable-features', 'HardwareMediaKeyHandling,MediaSessionService');
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
