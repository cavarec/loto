'use strict';
const big = document.getElementById('big');
const historyEl = document.getElementById('history');
const clubEl = document.getElementById('club');
const logoEl = document.getElementById('logo');
const lotEl = document.getElementById('lot');
let lastShown = null;

function fileUrl(p) {
  if (!p) return '';
  const norm = p.replace(/\\/g, '/');
  return encodeURI('file://' + (norm.startsWith('/') ? '' : '/') + norm).replace(/#/g, '%23');
}

function render(state) {
  clubEl.textContent = state.club || '';
  if (state.logoPath) { logoEl.src = fileUrl(state.logoPath); logoEl.hidden = false; } else { logoEl.hidden = true; logoEl.removeAttribute('src'); }
  lotEl.textContent = '';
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

  historyEl.textContent = '';
  const previous = h.slice(0, -1).slice(-8).reverse(); // les 8 précédents, le plus récent d'abord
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
