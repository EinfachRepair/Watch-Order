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
    // launched by Steam: Steam sets SteamAppId; steam_appid.txt is only for development (Valve advises
    // against shipping it, and the SteamPipe build excludes it)
    const appId = Number(process.env.SteamAppId || process.env.STEAM_APP_ID || (idFile ? fs.readFileSync(idFile, 'utf8').trim() : 0));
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

// ---------------------------------------------------------------- self test (CI): --selftest <outDir>
const selftestIdx = process.argv.indexOf('--selftest');
const SELFTEST = selftestIdx > 0 ? path.resolve(process.argv[selftestIdx + 1] || 'selftest-out') : null;
async function runSelftest() {
  const wc = win.webContents;
  const report = { ok: false, steps: [] };
  const step = (name, ok, info) => report.steps.push({ name, ok, info });
  try {
    fs.mkdirSync(SELFTEST, { recursive: true });
    await new Promise((r) => (wc.isLoading() ? wc.once('did-finish-load', r) : r()));
    await new Promise((r) => setTimeout(r, 2500));
    step('native bridge exposed', await wc.executeJavaScript('!!window.puzzlaraNative && window.puzzlaraNative.platform === "electron"'));
    step('menu rendered', await wc.executeJavaScript('!!document.querySelector(".menu .logo")'));
    step('quit button (electron only)', await wc.executeJavaScript('[...document.querySelectorAll(".menu-foot .btn")].some(b => /Beenden|Quit/.test(b.textContent))'));
    fs.writeFileSync(path.join(SELFTEST, 'menu.png'), (await wc.capturePage()).toPNG());
    await wc.executeJavaScript('window.__puzzlara.app.go({ name: "puzzle", config: window.__puzzlara.levelConfig(150, false, true) })');
    const t0 = Date.now();
    let ready = false;
    while (!ready && Date.now() - t0 < 60000) {
      await new Promise((r) => setTimeout(r, 250));
      ready = await wc.executeJavaScript('!!window.__puzzlaraPuzzle && !document.querySelector(".loading")');
    }
    step('level 150 loaded (worker + atlas)', ready, `${Date.now() - t0} ms`);
    await new Promise((r) => setTimeout(r, 1500));
    fs.writeFileSync(path.join(SELFTEST, 'puzzle.png'), (await wc.capturePage()).toPNG());
    const pieces = await wc.executeJavaScript('window.__puzzlaraPuzzle.model.count');
    step('pieces on table', pieces > 0, pieces);
    report.ok = report.steps.every((s) => s.ok);
  } catch (e) {
    step('exception', false, String(e));
  }
  fs.writeFileSync(path.join(SELFTEST, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  app.exit(report.ok ? 0 : 1);
}

app.whenReady().then(() => {
  protocol.handle('app', (req) => {
    const { pathname } = new URL(req.url);
    let rel;
    try {
      rel = decodeURIComponent(pathname);
    } catch {
      return new Response('bad request', { status: 400 });
    }
    const file = path.normalize(path.join(APP_DIR, rel));
    if (file !== APP_DIR && !file.startsWith(APP_DIR + path.sep)) return new Response('forbidden', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  initSteam();
  createWindow();
  if (SELFTEST) void runSelftest();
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
