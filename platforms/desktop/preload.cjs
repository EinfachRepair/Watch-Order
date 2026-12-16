/** Exposes a minimal, safe native bridge to the web game (window.puzzlaraNative). */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('puzzlaraNative', {
  platform: 'electron',
  saveImage: (fileName, dataUrl) => ipcRenderer.invoke('save-image', fileName, dataUrl),
  steamUnlock: (apiName) => ipcRenderer.send('steam-unlock', apiName),
  steamSubmitScore: (board, seconds) => ipcRenderer.send('steam-score', board, seconds),
  steamFriendsInvite: (roomCode) => ipcRenderer.send('steam-invite', roomCode),
  setFullscreen: (on) => ipcRenderer.send('fullscreen', on),
  quit: () => ipcRenderer.send('quit'),
});
