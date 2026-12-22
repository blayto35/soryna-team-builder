const { app, BrowserWindow, ipcMain, clipboard, shell } = require('electron');
const path = require('path');
const store = require('./store');

const PRELOAD = path.join(__dirname, 'preload.js');
let mainWin = null;

function createMainWindow() {
  mainWin = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1180,
    minHeight: 700,
    backgroundColor: '#0b0b10',
    title: 'Soryna Draft',
    autoHideMenuBar: true,
    show: false,
    webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  mainWin.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  mainWin.once('ready-to-show', () => mainWin.show());
  mainWin.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWin.webContents.on('will-navigate', (e) => e.preventDefault());
  mainWin.on('closed', () => (mainWin = null));
}

function registerIpc() {
  ipcMain.handle('app:info', () => ({ version: app.getVersion() }));
  ipcMain.handle('settings:get', () => store.getSettings());
  ipcMain.handle('settings:set', (_e, patch) => store.setSettings(JSON.parse(JSON.stringify(patch || {}))));
  ipcMain.handle('series:get', () => store.getSeries());
  ipcMain.handle('series:save', (_e, series) => store.saveSeries(series ? JSON.parse(JSON.stringify(series)) : null));
  ipcMain.handle('clipboard:write', (_e, text) => {
    clipboard.writeText(String(text || ''));
    return true;
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWin) return;
    if (mainWin.isMinimized()) mainWin.restore();
    mainWin.focus();
  });
  app.whenReady().then(() => {
    app.setAppUserModelId('com.blayto.soryna-draft');
    registerIpc();
    createMainWindow();
  });
  app.on('window-all-closed', () => app.quit());
}
