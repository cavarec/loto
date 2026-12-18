'use strict';
const $ = (id) => document.getElementById(id);
let state = { history: [], club: '', lot: '', maxNumber: 90 };
let expressions = {};
let queue = []; // { text, result }
let listening = false;
const merger = new LotoMerger.SegmentMerger((t) => handleSegment(t, true), 800);
// Chemin rapide : un nombre fiable et stable dans le résultat partiel part sans attendre la fin de phrase.
const FAST = { stableMs: 300, extendableMs: 900, echoMs: 4000 };
let fast = { timer: null, committed: null };
let lastShown = { value: null, at: 0 };

const LABEL = { high: 'Fiable', medium: 'À vérifier', low: 'Douteux' };

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function log(msg) {
  const d = el('div', '', new Date().toLocaleTimeString('fr-FR') + '  ' + msg);
  $('log').prepend(d);
  while ($('log').children.length > 80) $('log').lastChild.remove();
}

function setStatus(msg) { $('status').textContent = msg || ''; }

// ---- File d'attente ----
function handleSegment(text, fromVoice) {
  text = String(text || '').trim();
  if (!text) return;
  const result = LotoParser.parse(text, { expressions, drawn: state.history, max: state.maxNumber });
  // Anti-écho : le même numéro déjà en file, ou affiché à l'instant, n'est pas ajouté une seconde fois.
  const top0 = result.candidates[0];
  if (fromVoice && top0 && (queue.some((q) => q.result.candidates[0].value === top0.value)
      || (lastShown.value === top0.value && Date.now() - lastShown.at < FAST.echoMs))) {
    log('Écho ignoré : « ' + text + ' »');
    return;
  }
  if (!result.candidates.length) {
    log('Ignoré : « ' + text + ' »' + (result.ignored.length ? ' (' + result.ignored[0].reason + ')' : ''));
    return;
  }
  const item = { text, result, timer: null, auto: false };
  queue.push(item);
  scheduleAuto(item);
  render();
}

// Mode automatique : une annonce fiable (et pas déjà sortie) part seule après le délai choisi.
function scheduleAuto(item) {
  const top = item.result.candidates[0];
  if (state.autoMode !== 'auto' || top.confidence !== 'high' || top.duplicate) return;
  item.auto = true;
  item.timer = setTimeout(() => {
    item.timer = null;
    if (queue.includes(item)) validate(item, top, false);
  }, state.autoDelay);
}

function cancelAuto(item) {
  if (item.timer !== null) { clearTimeout(item.timer); item.timer = null; }
  item.auto = false;
}

async function validate(item, candidate, force) {
  const wasAuto = item.auto && item.timer === null && state.autoMode === 'auto';
  cancelAuto(item);
  const r = await window.loto.addDraw(candidate.value, { force });
  if (r.ok) {
    queue = queue.filter((q) => q !== item);
    lastShown = { value: candidate.value, at: Date.now() };
    log((wasAuto ? 'Affiché automatiquement : ' : 'Affiché : ') + candidate.value);
    setStatus('');
  } else if (r.duplicate) {
    setStatus('Le ' + candidate.value + ' est déjà sorti. Cliquez « Forcer » pour l\'afficher quand même.');
    item.forceValue = candidate;
  } else setStatus(r.reason);
  render();
}

function ignoreCurrent() {
  if (!queue.length) return;
  cancelAuto(queue[0]);
  log('Ignoré : « ' + queue[0].text + ' »');
  queue.shift(); setStatus(''); render();
}

// ---- Rendu ----
function render() {
  const cur = $('current');
  cur.textContent = '';
  if (!queue.length) {
    cur.append(el('div', 'empty', 'En attente d\'une annonce…'));
  } else {
    const item = queue[0], top = item.result.candidates[0];
    const row = el('div', 'row');
    row.append(el('div', 'num', String(top.value)));
    const side = el('div');
    side.append(el('span', 'badge ' + top.confidence, LABEL[top.confidence]));
    side.append(el('div', 'said', '« ' + item.text + ' »'));
    if (top.reasons.length) side.append(el('div', 'reasons', top.reasons.join(' · ')));
    if (item.auto && item.timer !== null) side.append(el('div', 'reasons', 'Affichage automatique en cours… Échap pour annuler'));
    row.append(side);
    cur.append(row);
    const actions = el('div', 'row'); actions.style.marginTop = '12px';
    const low = top.confidence === 'low';
    const ok = el('button', low ? 'danger' : 'big', low ? 'Afficher quand même le ' + top.value : 'Afficher le ' + top.value + '  (Entrée)');
    ok.onclick = () => validate(item, top, false);
    const no = el('button', 'secondary', 'Ignorer (Échap)');
    no.onclick = ignoreCurrent;
    actions.append(ok, no);
    if (item.forceValue) {
      const f = el('button', 'danger', 'Forcer le ' + item.forceValue.value);
      f.onclick = () => validate(item, item.forceValue, true);
      actions.append(f);
    }
    for (const alt of item.result.candidates.slice(1)) {
      const b = el('button', 'secondary', 'Plutôt le ' + alt.value);
      b.onclick = () => validate(item, alt, false);
      actions.append(b);
    }
    cur.append(actions);
  }

  const q = $('queue'); q.textContent = '';
  if (queue.length <= 1) q.append(el('span', 'hint', queue.length ? 'Pas d\'autre annonce en attente.' : 'Rien à valider.'));
  queue.slice(1).forEach((item) => {
    const top = item.result.candidates[0];
    const r = el('div', 'qitem');
    r.append(el('b', '', String(top.value)), el('span', 'badge ' + top.confidence, LABEL[top.confidence]),
      el('span', '', '« ' + item.text + ' »'));
    q.append(r);
  });

  const h = $('hist'); h.textContent = '';
  state.history.forEach((n, i) => h.append(el('div', 'hchip' + (i === state.history.length - 1 ? ' last' : ''), String(n))));
  $('count').textContent = state.history.length ? '(' + state.history.length + ' / ' + state.maxNumber + ')' : '';
  $('undo').disabled = !state.history.length;
}

function applyState(s) {
  state = s;
  if (document.activeElement !== $('sttMode')) $('sttMode').value = s.sttMode || 'grammar';
  $('showBoard').checked = s.showBoard !== false;
  $('autoMode').value = s.autoMode || 'manual';
  $('autoDelay').value = String(s.autoDelay === undefined ? 0 : s.autoDelay);
  if (document.activeElement !== $('club')) $('club').value = s.club || '';
  if (document.activeElement !== $('lot')) $('lot').value = s.lot || '';
  $('range').value = String(s.maxNumber);
  render();
}

// ---- Événements ----
document.addEventListener('keydown', (e) => {
  const inField = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName);
  if (e.key === 'Enter' && (!inField || e.ctrlKey) && queue.length) {
    e.preventDefault();
    const top = queue[0].result.candidates[0];
    if (top.confidence === 'low') {
      // Un candidat douteux ne part jamais sur le grand écran par simple Entrée.
      setStatus('Annonce douteuse : cliquez sur le bouton pour l\'afficher quand même, ou Échap pour l\'ignorer.');
    } else validate(queue[0], top, false);
  } else if (e.key === 'Escape' && !inField) { ignoreCurrent(); }
  else if (e.key === 'z' && e.ctrlKey) { e.preventDefault(); window.loto.undo(); log('Dernier numéro annulé'); }
});

$('manual').addEventListener('keydown', async (e) => {
  if (e.key !== 'Enter') return;
  e.stopPropagation();
  const n = parseInt($('manual').value, 10);
  const r = await window.loto.addDraw(n, {});
  if (r.ok) { log('Saisi à la main : ' + n); $('manual').value = ''; setStatus(''); }
  else setStatus(r.reason + (r.duplicate ? ' (utilisez la file pour forcer)' : ''));
});

$('simGo').onclick = () => { $('sim').value.split('\n').forEach(handleSegment); $('sim').value = ''; };
$('undo').onclick = () => { window.loto.undo(); log('Dernier numéro annulé'); };
$('reset').onclick = async () => { if (await window.loto.reset()) { queue.forEach(cancelAuto); queue = []; log('Nouvelle partie'); render(); } };
$('club').oninput = () => window.loto.setSettings({ club: $('club').value });
$('lot').oninput = () => window.loto.setSettings({ lot: $('lot').value });
$('range').onchange = () => window.loto.setSettings({ maxNumber: Number($('range').value) });
$('logo').onclick = () => window.loto.pickLogo();
$('logoClear').onclick = () => window.loto.clearLogo();
$('expr').onclick = () => window.loto.openExpressions();
$('openDisplay').onclick = async () => {
  const r = await window.loto.openDisplay(Number($('screens').value) || undefined);
  log(r.windowed ? 'Grand écran ouvert en fenêtre (un seul écran détecté)' : 'Grand écran ouvert en plein écran');
};
$('closeDisplay').onclick = () => window.loto.closeDisplay();

// ---- Chemin rapide (résultats partiels) ----
function clearFast() { if (fast.timer !== null) { clearTimeout(fast.timer); fast.timer = null; } }

function onPartial(text) {
  $('heard').textContent = text || '…';
  clearFast();
  if (!text) return;
  const r = LotoParser.parse(text, { expressions, drawn: state.history, max: state.maxNumber });
  const top = r.candidates[0];
  if (!top || r.candidates.length !== 1 || top.confidence !== 'high' || top.duplicate) return;
  if (fast.committed === top.value) return; // déjà engagé pour cette phrase
  // Un nombre qui peut encore s'allonger (« quarante ») attend plus longtemps qu'un nombre complet (« quarante sept »).
  const wait = LotoParser.canExtend(text, state.maxNumber) ? FAST.extendableMs : FAST.stableMs;
  fast.timer = setTimeout(() => {
    fast.timer = null;
    fast.committed = top.value;
    handleSegment(text, true);
  }, wait);
}

function onFinal(text) {
  log('Entendu : « ' + text + ' »');
  clearFast();
  const committed = fast.committed;
  fast.committed = null;
  if (committed !== null) {
    const r = LotoParser.parse(text, { expressions, max: state.maxNumber });
    if (r.candidates.some((c) => c.value === committed)) return; // déjà traité par le chemin rapide
  }
  merger.push(text);
}

// ---- Écoute micro ----
function setSttStatus(msg, isError) {
  $('sttStatus').textContent = msg || '';
  $('sttStatus').style.color = isError ? '#b3261e' : '#5b6491';
}

async function startListening() {
  $('listen').disabled = true;
  try {
    const r = await window.loto.sttStart();
    if (!r.ok) { setSttStatus(r.message, true); return; }
    try { localStorage.setItem('loto.mic', $('mic').value); } catch (_) { /* ignore */ }
    await LotoAudio.start($('mic').value || undefined, {
      processing: $('proc').checked,
      onPcm: (ab) => window.loto.sendAudio(ab),
      onLevel: (lv) => { $('level').style.width = Math.min(100, Math.round(Math.sqrt(lv) * 100)) + '%'; },
    });
    listening = true;
    $('listen').textContent = 'Arrêter l\'écoute';
    $('listen').className = 'danger';
    log('Écoute démarrée');
  } catch (err) {
    await window.loto.sttStop();
    setSttStatus('Micro indisponible : ' + (err && err.message || err), true);
  } finally { $('listen').disabled = false; }
}

async function stopListening() {
  await LotoAudio.stop();
  await window.loto.sttStop();
  clearFast(); fast.committed = null;
  merger.flush();
  listening = false;
  $('listen').textContent = 'Démarrer l\'écoute';
  $('listen').className = '';
  $('level').style.width = '0';
  $('heard').textContent = '—';
  log('Écoute arrêtée');
}

$('autoMode').onchange = async () => {
  await window.loto.setSettings({ autoMode: $('autoMode').value });
  if ($('autoMode').value !== 'auto') queue.forEach(cancelAuto);
  log($('autoMode').value === 'auto' ? 'Mode automatique activé' : 'Validation manuelle activée');
  render();
};
$('showBoard').onchange = () => window.loto.setSettings({ showBoard: $('showBoard').checked });
$('autoDelay').onchange = () => window.loto.setSettings({ autoDelay: Number($('autoDelay').value) });

$('listen').onclick = () => (listening ? stopListening() : startListening());
$('sttMode').onchange = async () => {
  await window.loto.setSettings({ sttMode: $('sttMode').value });
  if (listening) { await stopListening(); await startListening(); } // le vocabulaire se recharge au redémarrage
};

async function initAudio() {
  let saved = '';
  try { saved = localStorage.getItem('loto.mic') || ''; } catch (_) { /* ignore */ }
  try {
    const inputs = await LotoAudio.listInputs();
    for (const d of inputs) { const o = document.createElement('option'); o.value = d.id; o.textContent = d.label; $('mic').append(o); }
    if (saved && inputs.some((d) => d.id === saved)) $('mic').value = saved;
    if (!inputs.length) setSttStatus('Aucune entrée audio détectée.', true);
  } catch (err) { setSttStatus('Impossible de lister les entrées audio : ' + (err && err.message || err), true); }
  window.loto.onSttPartial(onPartial);
  window.loto.onSttFinal(onFinal);
  window.loto.onSttStatus((s) => { setSttStatus(s.message, s.state === 'error'); if (s.state === 'error' && listening) stopListening(); });
}

async function init() {
  const screens = await window.loto.listScreens();
  for (const s of screens) { const o = document.createElement('option'); o.value = s.id; o.textContent = s.label; $('screens').append(o); }
  if (screens.length > 1) $('screens').selectedIndex = 1;
  expressions = Object.fromEntries(Object.entries(await window.loto.getExpressions()).filter(([k]) => !k.startsWith('_')));
  applyState(await window.loto.getState());
  window.loto.onState(applyState);
  // Point d'entrée commun aux annonces simulées et à la reconnaissance vocale :
  window.lotoHandleSegment = handleSegment;
  initAudio();
}
init();
