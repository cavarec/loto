'use strict';
const { app, BrowserWindow, ipcMain, dialog, screen, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const DEFAULT_STATE = { history: [], club: '', lot: '', logoPath: '', maxNumber: 90 };
let state = Object.assign({}, DEFAULT_STATE);
let operatorWin = null;
let displayWin = null;

const stateFile = () => path.join(app.getPath('userData'), 'state.json');
const exprFile = () => path.join(app.getPath('userData'), 'expressions.json');

function loadState() {
  try {
    const saved = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
    state = Object.assign({}, DEFAULT_STATE, saved);
  } catch (_) { /* premier lancement */ }
}

function saveState() {
  try { fs.writeFileSync(stateFile(), JSON.stringify(state)); } catch (_) { /* non bloquant */ }
}

function broadcast() {
  saveState();
  for (const w of [operatorWin, displayWin]) {
    if (w && !w.isDestroyed()) w.webContents.send('state:update', state);
  }
}

function loadExpressions() {
  if (!fs.existsSync(exprFile())) {
    try { fs.copyFileSync(path.join(__dirname, 'expressions.json'), exprFile()); } catch (_) { /* ignore */ }
  }
  try { return JSON.parse(fs.readFileSync(exprFile(), 'utf8')); } catch (_) {
    return JSON.parse(fs.readFileSync(path.join(__dirname, 'expressions.json'), 'utf8'));
  }
}

function createOperator() {
  operatorWin = new BrowserWindow({
    width: 1100, height: 760, title: 'Loto – Opérateur',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  operatorWin.setMenuBarVisibility(false);
  operatorWin.loadFile(path.join(__dirname, 'operator.html'));
  operatorWin.on('closed', () => { operatorWin = null; closeDisplay(); app.quit(); });
}

function listScreens() {
  const primaryId = screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map((d, i) => ({
    id: d.id, label: 'Écran ' + (i + 1) + ' (' + d.bounds.width + '×' + d.bounds.height + ')' + (d.id === primaryId ? ' – principal' : ''),
  }));
}

function closeDisplay() {
  if (displayWin && !displayWin.isDestroyed()) displayWin.close();
  displayWin = null;
}

function openDisplay(displayId) {
  closeDisplay();
  const all = screen.getAllDisplays();
  let target = all.find((d) => d.id === displayId);
  if (!target) {
    const current = operatorWin ? screen.getDisplayMatching(operatorWin.getBounds()) : screen.getPrimaryDisplay();
    target = all.find((d) => d.id !== current.id) || null; // projecteur = l'autre écran
  }
  const windowed = !target;
  const b = (target || screen.getPrimaryDisplay()).bounds;
  displayWin = new BrowserWindow({
    x: windowed ? b.x + 60 : b.x, y: windowed ? b.y + 60 : b.y,
    width: windowed ? 960 : b.width, height: windowed ? 540 : b.height,
    frame: windowed, fullscreen: !windowed, autoHideMenuBar: true, backgroundColor: '#0b1020',
    title: 'Loto – Grand écran',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  displayWin.setMenuBarVisibility(false);
  displayWin.loadFile(path.join(__dirname, 'display.html'));
  displayWin.on('closed', () => { displayWin = null; });
  return { windowed };
}

function registerIpc() {
  ipcMain.handle('state:get', () => state);
  ipcMain.handle('expressions:get', () => loadExpressions());
  ipcMain.handle('expressions:open', () => { loadExpressions(); return shell.openPath(exprFile()); });
  ipcMain.handle('screens:list', () => listScreens());
  ipcMain.handle('display:open', (_e, id) => openDisplay(id));
  ipcMain.handle('display:close', () => { closeDisplay(); return true; });
  ipcMain.handle('display:isOpen', () => !!(displayWin && !displayWin.isDestroyed()));

  ipcMain.handle('draw:add', (_e, n, opts) => {
    n = Number(n);
    if (!Number.isInteger(n) || n < 1 || n > state.maxNumber) return { ok: false, reason: 'Numéro hors plage' };
    if (state.history.includes(n) && !(opts && opts.force)) return { ok: false, reason: 'Déjà sorti', duplicate: true };
    state.history.push(n);
    broadcast();
    return { ok: true };
  });
  ipcMain.handle('draw:undo', () => { state.history.pop(); broadcast(); return true; });
  ipcMain.handle('game:reset', async () => {
    const r = await dialog.showMessageBox(operatorWin, {
      type: 'question', buttons: ['Annuler', 'Nouvelle partie'], defaultId: 0, cancelId: 0,
      message: 'Effacer tous les numéros sortis et démarrer une nouvelle partie ?',
    });
    if (r.response !== 1) return false;
    state.history = []; broadcast(); return true;
  });
  ipcMain.handle('settings:set', (_e, patch) => {
    for (const k of ['club', 'lot']) if (typeof patch[k] === 'string') state[k] = patch[k].slice(0, 120);
    if (patch.maxNumber === 75 || patch.maxNumber === 90) state.maxNumber = patch.maxNumber;
    broadcast(); return state;
  });
  ipcMain.handle('logo:pick', async () => {
    const r = await dialog.showOpenDialog(operatorWin, {
      properties: ['openFile'], filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'svg', 'webp'] }],
    });
    if (r.canceled || !r.filePaths[0]) return state;
    state.logoPath = r.filePaths[0]; broadcast(); return state;
  });
  ipcMain.handle('logo:clear', () => { state.logoPath = ''; broadcast(); return state; });
}

app.whenReady().then(() => {
  loadState();
  registerIpc();
  createOperator();
  // Ouvre le grand écran tout de suite si un projecteur est branché.
  if (screen.getAllDisplays().length > 1) openDisplay();
});
app.on('window-all-closed', () => app.quit());
