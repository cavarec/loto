'use strict';
const { app, BrowserWindow, ipcMain, dialog, screen, shell, session } = require('electron');
const { Stt, findModel } = require('./stt');
const parser = require('./parser');
const path = require('path');
const fs = require('fs');

const DEFAULT_STATE = { history: [], club: '', lot: '', logoPath: '', maxNumber: 90, sttMode: 'grammar', autoMode: 'manual', autoDelay: 0, showBoard: true };
let state = Object.assign({}, DEFAULT_STATE);
let operatorWin = null;
let displayWin = null;
let stt = null;

const stateFile = () => path.join(app.getPath('userData'), 'state.json');
const exprFile = () => path.join(app.getPath('userData'), 'expressions.json');

function loadState() {
  try {
    const saved = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
    state = Object.assign({}, DEFAULT_STATE, saved);
    // Migration 0.5 : l'ancien délai par défaut (1 s) rendait l'affichage trop lent.
    if (!saved.fastPath) { if (state.autoDelay === 1000) state.autoDelay = 0; state.fastPath = true; }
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

// ---- Reconnaissance vocale ----
function sendOperator(channel, payload) {
  if (operatorWin && !operatorWin.isDestroyed()) operatorWin.webContents.send(channel, payload);
}

function modelDirs() {
  return [
    path.join(app.getPath('userData'), 'models'),
    process.resourcesPath ? path.join(process.resourcesPath, 'models') : null,
    path.join(__dirname, '..', 'models'),
  ];
}

// Faux moteur pour les tests (LOTO_FAKE_STT=1) : compte les octets et « entend » une annonce.
function fakeVosk() {
  let bytes = 0, announced = false;
  return {
    Model: class { free() {} },
    Recognizer: class {
      // 1,0 s : « quarante » · 1,25 s : « quarante sept » · 2,0 s : fin de phrase
      acceptWaveformAsync(buf) { bytes += buf.length; if (!announced && bytes > 64000) { announced = true; return Promise.resolve(true); } return Promise.resolve(false); }
      result() { return { text: 'quarante sept' }; }
      partialResult() { return { partial: announced ? '' : bytes > 40000 ? 'quarante sept' : bytes > 32000 ? 'quarante' : '' }; }
      finalResult() { return { text: '' }; }
      free() {}
    },
  };
}

async function startStt() {
  if (stt && stt.running) return { ok: true };
  const fake = process.env.LOTO_FAKE_STT === '1';
  const modelPath = fake ? '(faux moteur)' : findModel(modelDirs());
  if (!modelPath) {
    const msg = 'Modèle vocal introuvable. Lancez « npm run model » (ou copiez le dossier du modèle dans ' + modelDirs()[0] + ').';
    sendOperator('stt:status', { state: 'error', message: msg });
    return { ok: false, message: msg };
  }
  sendOperator('stt:status', { state: 'loading', message: 'Chargement du modèle…' });
  stt = new Stt({
    vosk: fake ? fakeVosk() : undefined,
    onPartial: (t) => sendOperator('stt:partial', t),
    onFinal: (t) => sendOperator('stt:final', t),
    onError: (m) => sendOperator('stt:status', { state: 'error', message: 'Erreur de reconnaissance : ' + m }),
  });
  try {
    const grammar = state.sttMode === 'grammar' ? parser.vocabulary(loadExpressions()) : null;
    stt.start({ modelPath, grammar });
  } catch (err) {
    stt = null;
    const msg = 'Impossible de démarrer la reconnaissance : ' + (err && err.message || err);
    sendOperator('stt:status', { state: 'error', message: msg });
    return { ok: false, message: msg };
  }
  sendOperator('stt:status', { state: 'ready', message: 'Reconnaissance prête (' + (state.sttMode === 'grammar' ? 'vocabulaire fermé' : 'mode libre') + ')' });
  return { ok: true };
}

async function stopStt() {
  if (!stt) return;
  const s = stt; stt = null;
  await s.stop();
  sendOperator('stt:status', { state: 'stopped', message: 'Écoute arrêtée' });
}

function registerIpc() {
  ipcMain.handle('stt:start', () => startStt());
  ipcMain.handle('stt:stop', () => stopStt());
  ipcMain.on('stt:audio', (_e, ab) => { if (stt) stt.feed(Buffer.from(ab)); });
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
    if (patch.sttMode === 'grammar' || patch.sttMode === 'free') state.sttMode = patch.sttMode;
    if (patch.autoMode === 'manual' || patch.autoMode === 'auto') state.autoMode = patch.autoMode;
    if ([0, 1000, 2000, 3000].includes(patch.autoDelay)) state.autoDelay = patch.autoDelay;
    if (typeof patch.showBoard === 'boolean') state.showBoard = patch.showBoard;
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
  // Le micro est autorisé pour nos fenêtres uniquement.
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => cb(permission === 'media'));
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'media');
  loadState();
  registerIpc();
  createOperator();
  // Ouvre le grand écran tout de suite si un projecteur est branché.
  if (screen.getAllDisplays().length > 1) openDisplay();
});
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => { stopStt(); });
