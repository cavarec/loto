/* Analyseur d'annonces de loto en français.
 * Entrée : une "phrase" (bloc de mots séparé par des silences).
 * Sortie : candidats {value, confidence, reasons[], source}.
 * Gère : nombre composé ("quarante-sept"), chiffre par chiffre suivi du nombre
 * ("quatre sept quarante sept"), chiffres seuls ("quatre sept"), expressions de loto.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.LotoParser = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const UNITS = ['', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf'];
  const TEENS = ['dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize',
    'dix sept', 'dix huit', 'dix neuf'];
  const TENS = { 2: 'vingt', 3: 'trente', 4: 'quarante', 5: 'cinquante', 6: 'soixante' };

  // Mots mis de côté : si la phrase en contient, on se méfie.
  const SUSPECT_WORDS = ['seconde', 'secondes', 'minute', 'minutes', 'euro', 'euros', 'ligne',
    'lignes', 'carton', 'cartons', 'quine', 'quines', 'tour', 'tours', 'partie', 'parties',
    'lot', 'lots', 'personne', 'personnes', 'fois', 'heure', 'heures', 'an', 'ans', 'tickets',
    'ticket', 'tombola', 'pause', 'entracte'];
  // Mots neutres qui ne comptent pas comme "bruit" dans une annonce.
  const FILLER = new Set(['le', 'la', 'les', 'l', 'numero', 'numeros', 'au', 'c', 'est', 'ce',
    'sorti', 'sortie', 'voila', 'alors', 'et', 'de', 'du', 'des', 'un']);

  function normalize(text) {
    return String(text)
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/œ/g, 'oe')
      .replace(/[-–—_,:;.!?'’"()\/]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function namesFor(n) {
    const out = new Set();
    if (n < 1 || n > 99) return [];
    if (n < 10) { out.add(UNITS[n]); return [...out]; }
    if (n < 20) { out.add(TEENS[n - 10]); return [...out]; }
    const t = Math.floor(n / 10), u = n % 10;
    if (t <= 6) {
      const base = TENS[t];
      if (u === 0) out.add(base);
      else if (u === 1) { out.add(base + ' et un'); out.add(base + ' un'); }
      else out.add(base + ' ' + UNITS[u]);
    } else if (t === 7) {
      const r = TEENS[n - 70];
      if (u === 1) { out.add('soixante et onze'); out.add('soixante onze'); }
      else out.add('soixante ' + r);
      if (u === 0) out.add('septante');
      else if (u === 1) { out.add('septante et un'); out.add('septante un'); }
      else out.add('septante ' + UNITS[u]);
    } else if (t === 8) {
      if (u === 0) { out.add('quatre vingt'); out.add('quatre vingts'); out.add('huitante'); }
      else {
        out.add('quatre vingt ' + UNITS[u]);
        out.add('huitante ' + UNITS[u]);
        if (u === 1) out.add('huitante et un');
      }
    } else if (t === 9) {
      out.add('quatre vingt ' + TEENS[u]);
      if (u === 0) out.add('nonante'); else out.add('nonante ' + UNITS[u]);
      if (u === 1) out.add('nonante et un');
    }
    return [...out];
  }

  const LOOKUP = new Map();
  for (let n = 1; n <= 99; n++) for (const name of namesFor(n)) LOOKUP.set(name, n);

  const NUM_WORDS = new Set(['zero']);
  for (const key of LOOKUP.keys()) for (const w of key.split(' ')) if (w !== 'et') NUM_WORDS.add(w);

  const SINGLE_DIGITS = new Set(['zero', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf']);

  const ORDER = { low: 0, medium: 1, high: 2 };
  const down = (c) => (c === 'high' ? 'medium' : 'low');

  // Découpe une suite de mots-nombres en éléments (plus long nombre possible d'abord).
  function splitRun(tokens) {
    const items = [];
    let i = 0;
    while (i < tokens.length) {
      let matched = null;
      for (let len = Math.min(5, tokens.length - i); len >= 1; len--) {
        const key = tokens.slice(i, i + len).join(' ');
        if (LOOKUP.has(key)) { matched = { value: LOOKUP.get(key), len, text: key }; break; }
        if (len === 1 && key === 'zero') { matched = { value: 0, len: 1, text: key }; break; }
      }
      if (!matched) { i++; continue; }
      matched.isDigit = matched.len === 1 && SINGLE_DIGITS.has(matched.text);
      items.push(matched);
      i += matched.len;
    }
    return items;
  }

  // Trouve les suites de mots-nombres dans la phrase normalisée.
  function extractRuns(words) {
    const runs = [];
    let cur = [];
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const isNum = NUM_WORDS.has(w);
      const isEtBetween = w === 'et' && cur.length > 0 && i + 1 < words.length && NUM_WORDS.has(words[i + 1]);
      if (isNum || isEtBetween) cur.push(w);
      else if (cur.length) { runs.push(cur); cur = []; }
    }
    if (cur.length) runs.push(cur);
    return runs;
  }

  function candidatesFromItems(items) {
    const out = [];
    let i = 0;
    while (i < items.length) {
      const a = items[i], b = items[i + 1], c = items[i + 2];
      if (a.isDigit && b && b.isDigit && c) {
        const composed = a.value * 10 + b.value;
        if (c.value === composed) {
          out.push({ value: composed, confidence: 'high', source: 'chiffres+nombre',
            reasons: ['chiffres et nombre concordent'] });
          i += 3; continue;
        }
        // Désaccord : on propose les deux lectures.
        out.push({ value: c.value, confidence: 'low', source: 'nombre',
          reasons: ['désaccord : nombre dit ' + c.value + ', chiffres ' + a.value + b.value] });
        out.push({ value: composed, confidence: 'low', source: 'chiffres',
          reasons: ['désaccord : chiffres ' + a.value + b.value + ', nombre dit ' + c.value] });
        i += 3; continue;
      }
      if (a.isDigit && b && b.isDigit) {
        out.push({ value: a.value * 10 + b.value, confidence: 'medium', source: 'chiffres',
          reasons: ['deux chiffres seuls, sans nombre pour confirmer'] });
        i += 2; continue;
      }
      if (a.value >= 10 || a.len > 1) {
        out.push({ value: a.value, confidence: 'high', source: 'nombre', reasons: [] });
      } else {
        out.push({ value: a.value, confidence: 'medium', source: 'chiffre',
          reasons: ['un seul chiffre'] });
      }
      i += 1;
    }
    return out;
  }

  /**
   * @param {string} text phrase reconnue
   * @param {object} opts { expressions:{phrase:valeur}, drawn:Iterable<number>, min, max }
   */
  function parse(text, opts) {
    opts = opts || {};
    const min = opts.min || 1, max = opts.max || 90;
    const drawn = new Set(opts.drawn || []);
    const expressions = opts.expressions || {};
    let norm = ' ' + normalize(text) + ' ';
    const ignored = [];
    let exprCands = [];

    // 1. Expressions de loto (ex. "les deux petits canards").
    const phrases = Object.keys(expressions).map((k) => [normalize(k), expressions[k]])
      .sort((x, y) => y[0].length - x[0].length);
    for (const [phrase, value] of phrases) {
      if (!phrase) continue;
      const needle = ' ' + phrase + ' ';
      if (norm.includes(needle)) {
        exprCands.push({ value, confidence: 'high', source: 'expression',
          reasons: ['expression « ' + phrase + ' »'] });
        norm = norm.split(needle).join(' ');
      }
    }
    norm = norm.replace(/\s+/g, ' ').trim();
    const words = norm ? norm.split(' ') : [];

    // 2. Nombres.
    let numCands = [];
    for (const run of extractRuns(words)) numCands = numCands.concat(candidatesFromItems(splitRun(run)));

    // 3. Fusion expression / nombre.
    let cands;
    if (exprCands.length && numCands.length) {
      cands = [];
      for (const e of exprCands) {
        const same = numCands.find((n) => n.value === e.value);
        if (same) cands.push({ value: e.value, confidence: 'high', source: 'expression+nombre',
          reasons: ['expression et nombre concordent'] });
        else {
          e.confidence = 'low'; e.reasons.push('désaccord avec le nombre dit');
          cands.push(e);
          for (const n of numCands) { n.confidence = 'low'; n.reasons.push('désaccord avec l\'expression'); cands.push(n); }
        }
      }
      // nombres non couverts par une expression
    } else cands = exprCands.concat(numCands);

    // 4. Plage.
    cands = cands.filter((c) => {
      if (c.value < min || c.value > max) {
        ignored.push({ value: c.value, reason: 'hors plage ' + min + '-' + max });
        return false;
      }
      return true;
    });

    // 5. Contexte : mots suspects, phrase longue, plusieurs candidats, doublons.
    const suspect = words.filter((w) => SUSPECT_WORDS.includes(w));
    const noise = words.filter((w) => !NUM_WORDS.has(w) && !FILLER.has(w));
    for (const c of cands) {
      if (suspect.length) { c.confidence = 'low'; c.reasons.push('contexte suspect : « ' + suspect[0] + ' »'); }
      else if (noise.length >= 3) { c.confidence = down(c.confidence); c.reasons.push('phrase longue autour du nombre'); }
      if (drawn.has(c.value)) { c.confidence = 'low'; c.reasons.push('déjà sorti'); c.duplicate = true; }
    }
    if (cands.length > 1 && cands.every((c) => !c.reasons.some((r) => r.startsWith('désaccord')))) {
      for (const c of cands) { c.confidence = 'low'; c.reasons.push('plusieurs nombres dans la phrase'); }
    }

    cands.sort((a, b) => ORDER[b.confidence] - ORDER[a.confidence]);
    return { text: String(text), normalized: norm, candidates: cands, ignored };
  }

  // Le dernier nombre de la phrase peut-il encore s'allonger ? (« quarante » -> « quarante sept »)
  // Sert à attendre plus longtemps avant d'afficher un nombre qui n'est peut-être pas fini.
  function canExtend(text, max) {
    max = max || 90;
    const words = normalize(text).split(' ').filter(Boolean);
    const runs = extractRuns(words);
    if (!runs.length) return false;
    const items = splitRun(runs[runs.length - 1]);
    if (!items.length) return false;
    const last = items[items.length - 1].text;
    for (const [key, n] of LOOKUP) if (n <= max && key.startsWith(last + ' ')) return true;
    return false;
  }

  // Mots du vocabulaire fermé pour le moteur vocal (formes avec accents, comme dans le lexique Vosk).
  const ACCENTED = { zero: 'zéro', numero: 'numéro', numeros: 'numéros', voila: 'voilà' };
  function vocabulary(expressions) {
    const words = new Set();
    const add = (w) => { if (w && w.length > 1 || w === 'l') words.add(ACCENTED[w] || w); };
    for (const w of NUM_WORDS) add(w);
    for (const w of FILLER) if (w !== 'c' && w !== 'l') add(w);
    for (const w of SUSPECT_WORDS) add(w);
    for (const phrase of Object.keys(expressions || {})) {
      if (phrase.startsWith('_')) continue;
      String(phrase).toLowerCase().split(/[\s\-'’]+/).filter(Boolean).forEach(add);
    }
    return [...words].sort();
  }

  return { parse, normalize, namesFor, vocabulary, canExtend, LOOKUP, SUSPECT_WORDS };
});
