'use strict';
const big = document.getElementById('big');
const historyEl = document.getElementById('history');
const clubEl = document.getElementById('club');
const logoEl = document.getElementById('logo');
const lotEl = document.getElementById('lot');
const boardEl = document.getElementById('board');
const contentEl = document.getElementById('content');
const screenEl = document.querySelector('.screen');
let lastShown = null;
let boardMax = 0;

function renderBoard(state) {
  const on = state.showBoard !== false;
  contentEl.classList.toggle('withboard', on);
  if (!on) return;
  const max = state.maxNumber;
  if (boardMax !== max) {
    boardMax = max;
    boardEl.textContent = '';
    const cols = max === 75 ? 15 : 10;
    boardEl.className = 'board' + (cols === 15 ? ' cols15' : '');
    boardEl.style.gridTemplateColumns = 'repeat(' + cols + ', 1fr)';
    for (let n = 1; n <= max; n++) {
      const c = document.createElement('div');
      c.className = 'cell'; c.id = 'cell' + n; c.textContent = String(n);
      boardEl.append(c);
    }
  }
  const drawn = new Set(state.history);
  const latest = state.history.length ? state.history[state.history.length - 1] : null;
  for (let n = 1; n <= max; n++) {
    const c = boardEl.children[n - 1];
    const cls = 'cell' + (drawn.has(n) ? ' drawn' : '') + (n === latest ? ' last' : '');
    if (c.className !== cls) c.className = cls; // inchangé = l'animation n'est pas relancée
  }
}

function fileUrl(p) {
  if (!p) return '';
  const norm = p.replace(/\\/g, '/');
  return encodeURI('file://' + (norm.startsWith('/') ? '' : '/') + norm).replace(/#/g, '%23');
}

function render(state) {
  clubEl.textContent = state.club || '';
  if (state.logoPath) { logoEl.src = fileUrl(state.logoPath); logoEl.hidden = false; } else { logoEl.hidden = true; logoEl.removeAttribute('src'); }
  lotEl.textContent = '';
  screenEl.classList.toggle('nolot', !state.lot);
  if (state.lot) { const b = document.createElement('b'); b.textContent = 'Lot en jeu :'; lotEl.append(b, state.lot); }

  const h = state.history;
  const latest = h.length ? h[h.length - 1] : null;
  if (latest === null) {
    big.textContent = 'En attente du premier numéro';
    big.className = 'big empty';
  } else {
    big.textContent = String(latest);
    big.className = 'big';
    if (latest !== lastShown) { void big.offsetWidth; big.classList.add('pop'); }
  }
  lastShown = latest;
  renderBoard(state);

  historyEl.textContent = '';
  const keep = state.showBoard !== false ? 5 : 8; // avec le tableau, 5 suffisent (une seule ligne)
  const previous = h.slice(0, -1).slice(-keep).reverse(); // les précédents, le plus récent d'abord
  if (h.length) {
    const c = document.createElement('div');
    c.className = 'count';
    c.textContent = h.length + ' / ' + state.maxNumber;
    historyEl.append(c);
  }
  for (const n of previous) {
    const chip = document.createElement('div');
    chip.className = 'chip';
    chip.textContent = String(n);
    historyEl.append(chip);
  }
}

window.loto.getState().then(render);
window.loto.onState(render);
