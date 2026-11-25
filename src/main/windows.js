const path = require('path');
const { BrowserWindow } = require('electron');

const ROOT = path.join(__dirname, '..', '..');

function createWindow() {
  const win = new BrowserWindow({
    width: 1100, height: 720, minWidth: 760, minHeight: 520,
    backgroundColor: '#16132a', autoHideMenuBar: true,
    webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true }
  });
  win.loadFile(path.join(ROOT, 'index.html'));
  return win;
}

module.exports = { createWindow };
