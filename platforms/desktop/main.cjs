/**
 * Puzzlara desktop shell (Electron). Serves the web build from a privileged app:// scheme
 * (so module workers and OffscreenCanvas work like on the web), adds native file saving,
 * fullscreen and – when running under Steam – achievements via steamworks.js.
 */
const { app, BrowserWindow, ipcMain, dialog, protocol, net, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const APP_DIR = path.join(__dirname, 'app');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

// ---------------------------------------------------------------- Steam (optional)
let steam = null;
function initSteam() {
  try {
    const idFile = [path.join(process.cwd(), 'steam_appid.txt'), path.join(path.dirname(process.execPath), 'steam_appid.txt')].find((f) => fs.existsSync(f));
    const appId = Number(process.env.STEAM_APP_ID || (idFile ? fs.readFileSync(idFile, 'utf8').trim() : 0));
    if (!appId) return;
    const steamworks = require('steamworks.js');
    steam = steamworks.init(appId);
    steamworks.electronEnableSteamOverlay?.();
    console.log('Steam initialised for', steam.localplayer.getName());
  } catch (e) {
    steam = null;
    console.log('Steam not available:', e.message);
  }
}

// ---------------------------------------------------------------- window
let win = null;
function createWindow() {
  win = new BrowserWindow({
    width: 1600,
    height: 960,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#12141c',
    title: 'Puzzlara',
    autoHideMenuBar: true,
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  win.once('ready-to-show', () => win.show());
  win.loadURL('app://puzzlara/index.html');
  // external links open in the system browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.on('enter-full-screen', () => win.webContents.send('fullscreen', true));
  win.on('leave-full-screen', () => win.webContents.send('fullscreen', false));
}

app.whenReady().then(() => {
  protocol.handle('app', (req) => {
    const { pathname } = new URL(req.url);
    const file = path.normalize(path.join(APP_DIR, decodeURIComponent(pathname)));
    if (!file.startsWith(APP_DIR)) return new Response('forbidden', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  initSteam();
  createWindow();
  app.on('activate', () => BrowserWindow.getAllWindows().length === 0 && createWindow());
});
app.on('window-all-closed', () => app.quit());

// ---------------------------------------------------------------- IPC
ipcMain.handle('save-image', async (_e, fileName, dataUrl) => {
  const res = await dialog.showSaveDialog(win, {
    defaultPath: path.join(app.getPath('pictures'), String(fileName).replace(/[\\/:*?"<>|]/g, '_')),
    filters: [{ name: 'PNG', extensions: ['png'] }],
  });
  if (res.canceled || !res.filePath) return false;
  const b64 = String(dataUrl).split(',')[1] ?? '';
  await fs.promises.writeFile(res.filePath, Buffer.from(b64, 'base64'));
  return true;
});
ipcMain.on('steam-unlock', (_e, name) => {
  try {
    if (steam && !steam.achievement.isActivated(name)) steam.achievement.activate(name);
  } catch (e) {
    console.log('achievement failed', e.message);
  }
});
ipcMain.on('steam-score', () => {
  // Steam leaderboards need the Steamworks C++ API; the bundled online leaderboard server is used instead.
});
ipcMain.on('steam-invite', () => {
  try {
    steam?.overlay?.activateDialog?.(0 /* Friends */);
  } catch {
    /* ignore */
  }
});
ipcMain.on('fullscreen', (_e, on) => win?.setFullScreen(!!on));
ipcMain.on('quit', () => app.quit());
ipcMain.handle('is-steam', () => !!steam);
