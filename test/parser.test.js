'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { parse, LOOKUP } = require('../src/parser.js');
const raw = require('../src/expressions.json');
const expressions = Object.fromEntries(Object.entries(raw).filter(([k]) => !k.startsWith('_')));

const top = (text, opts) => {
  const r = parse(text, Object.assign({ expressions }, opts));
  return r.candidates[0] || null;
};

test('nombres composés 1 à 90', () => {
  const cases = {
    'un': 1, 'sept': 7, 'dix': 10, 'onze': 11, 'seize': 16, 'dix-sept': 17, 'vingt': 20,
    'vingt et un': 21, 'vingt-deux': 22, 'trente-trois': 33, 'quarante-sept': 47,
    'cinquante-six': 56, 'soixante': 60, 'soixante et un': 61, 'soixante-neuf': 69,
    'soixante-dix': 70, 'soixante et onze': 71, 'soixante-dix-sept': 77, 'soixante-dix-neuf': 79,
    'quatre-vingts': 80, 'quatre-vingt': 80, 'quatre-vingt-un': 81, 'quatre-vingt-huit': 88,
    'quatre-vingt-dix': 90, 'septante': 70, 'nonante': 90, 'huitante-trois': 83,
  };
  for (const [text, value] of Object.entries(cases)) {
    const c = top(text);
    assert.ok(c, text + ' → aucun candidat');
    assert.strictEqual(c.value, value, text);
    assert.notStrictEqual(c.confidence, 'low', text);
  }
});

test('table complète 1..99 sans collision', () => {
  const seen = new Map();
  for (const [name, n] of LOOKUP) {
    assert.ok(!seen.has(name) || seen.get(name) === n, name);
    seen.set(name, n);
  }
  for (let n = 1; n <= 99; n++) assert.ok([...LOOKUP.values()].includes(n), 'manque ' + n);
});

test('style chiffre par chiffre + nombre', () => {
  for (const [text, v] of [
    ['quatre sept quarante sept', 47],
    ['quatre, sept : quarante-sept', 47],
    ['trois huit trente-huit', 38],
    ['zéro sept sept', 7],
    ['neuf zéro quatre-vingt-dix', 90],
    ['sept sept soixante-dix-sept', 77],
    ['six cinq soixante-cinq', 65],
  ]) {
    const c = top(text);
    assert.strictEqual(c.value, v, text);
    assert.strictEqual(c.confidence, 'high', text);
  }
});

test('chiffres seuls = confiance moyenne', () => {
  const c = top('quatre sept');
  assert.strictEqual(c.value, 47);
  assert.strictEqual(c.confidence, 'medium');
});

test('désaccord chiffres / nombre', () => {
  const r = parse('quatre sept quarante-huit', { expressions });
  assert.strictEqual(r.candidates.length, 2);
  assert.ok(r.candidates.every((c) => c.confidence === 'low'));
  assert.deepStrictEqual(r.candidates.map((c) => c.value).sort(), [47, 48]);
});

test('expressions de loto', () => {
  assert.strictEqual(top('les deux petits canards').value, 22);
  assert.strictEqual(top('les deux petits canards').confidence, 'high');
  const m = top('les deux petits canards vingt-deux');
  assert.strictEqual(m.value, 22);
  assert.strictEqual(m.confidence, 'high');
  assert.strictEqual(top('jambes de bois onze').value, 11);
  const bad = parse('jambes de bois douze', { expressions });
  assert.ok(bad.candidates.every((c) => c.confidence === 'low'));
});

test('commentaires de l\'animateur ignorés ou suspects', () => {
  assert.strictEqual(parse('allez on se concentre', { expressions }).candidates.length, 0);
  assert.strictEqual(parse('bonne chance à tous', { expressions }).candidates.length, 0);
  const sec = top('il reste trente secondes');
  assert.strictEqual(sec.confidence, 'low');
  const lot = top('le lot numéro deux est un panier garni');
  assert.strictEqual(lot.confidence, 'low');
  const ok = top('le numéro quarante-sept');
  assert.strictEqual(ok.confidence, 'high');
});

test('hors plage et doublons', () => {
  const r = parse('quatre-vingt-onze', { expressions });
  assert.strictEqual(r.candidates.length, 0);
  assert.strictEqual(r.ignored[0].value, 91);
  const d = top('quarante-sept', { drawn: [47] });
  assert.strictEqual(d.confidence, 'low');
  assert.ok(d.duplicate);
});

test('plusieurs nombres dans une phrase = faible confiance', () => {
  const r = parse('trente-deux quarante-cinq', { expressions });
  assert.strictEqual(r.candidates.length, 2);
  assert.ok(r.candidates.every((c) => c.confidence === 'low'));
});

test('canExtend : un nombre incomplet peut s\'allonger', () => {
  const { canExtend } = require('../src/parser.js');
  for (const t of ['quarante', 'vingt', 'quatre vingt', 'soixante dix', 'dix', 'vingt et']) assert.strictEqual(canExtend(t), true, t);
  for (const t of ['quarante sept', 'vingt deux', 'trente huit', 'quatre sept quarante sept', 'quatre vingt dix', 'sept']) assert.strictEqual(canExtend(t), false, t);
  assert.strictEqual(canExtend('allez on y va'), false);
});
