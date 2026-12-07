const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  init: () => ipcRenderer.invoke('init'),
  pick: () => ipcRenderer.invoke('pick'),
  rescan: () => ipcRenderer.invoke('rescan'),
  onLibrary: (cb) => ipcRenderer.on('library-updated', (_, d) => cb(d)),
  loadPlaylists: () => ipcRenderer.invoke('playlists-load'),
  savePlaylists: (lists) => ipcRenderer.invoke('playlists-save', lists),
  thumb: (p) => ipcRenderer.invoke('thumb', p),
  setMini: (on) => ipcRenderer.invoke('set-mini', on),
  sendState: (s) => ipcRenderer.send('player-state', s),
  addHistory: (rec) => ipcRenderer.send('history-add', rec),
  onCommand: (cb) => ipcRenderer.on('command', (_, name) => cb(name)),
  info: (p) => ipcRenderer.invoke('info', p),
  saveLrc: (p, t) => ipcRenderer.invoke('save-lrc', p, t),
  fetchLrc: (p) => ipcRenderer.invoke('fetch-lrc', p),
  fetchAll: (paths) => ipcRenderer.invoke('fetch-all', paths),
  cancelFetch: () => ipcRenderer.invoke('cancel-fetch'),
  pickCover: () => ipcRenderer.invoke('pick-cover'),
  setCover: (files, img) => ipcRenderer.invoke('set-cover', files, img),
  resetCover: (files) => ipcRenderer.invoke('reset-cover', files),
  onProgress: (cb) => ipcRenderer.on('fetch-progress', (_, p) => cb(p))
});
