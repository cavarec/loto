'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Stt, findModel, cleanText } = require('../src/stt.js');
const { SegmentMerger } = require('../src/merger.js');
const { vocabulary } = require('../src/parser.js');

// Faux moteur Vosk : renvoie des résultats scriptés.
function fakeVosk(script) {
  const log = { grammar: null, freed: 0 };
  return {
    log,
    setLogLevel() {},
    Model: class { free() { log.freed++; } },
    Recognizer: class {
      constructor(p) { log.grammar = p.grammar || null; this.i = 0; }
      async acceptWaveformAsync() { this.step = script[this.i++] || {}; return !!this.step.final; }
      result() { return { text: this.step.final }; }
      partialResult() { return { partial: this.step.partial || '' }; }
      finalResult() { return { text: script.finalText || '' }; }
      free() { log.freed++; }
    },
  };
}

test('Stt : partiels et finals dans l\'ordre, [unk] retiré', async () => {
  const events = [];
  const vosk = fakeVosk([{ partial: 'quatre' }, { partial: 'quatre sept' }, { final: 'quatre sept [unk] quarante sept' }]);
  const stt = new Stt({ vosk, onPartial: (t) => events.push(['p', t]), onFinal: (t) => events.push(['f', t]), onError: (m) => events.push(['e', m]) });
  stt.start({ modelPath: '/x', grammar: ['quatre', 'sept'] });
  assert.ok(stt.running);
  assert.deepStrictEqual(vosk.log.grammar, ['quatre', 'sept', '[unk]']);
  for (let i = 0; i < 3; i++) stt.feed(Buffer.alloc(3200));
  await stt.stop();
  assert.deepStrictEqual(events, [['p', 'quatre'], ['p', 'quatre sept'], ['f', 'quatre sept quarante sept']]);
  assert.strictEqual(stt.running, false);
  assert.strictEqual(vosk.log.freed, 2);
});

test('Stt : mode libre = pas de grammaire ; résultat final à l\'arrêt', async () => {
  const events = [];
  const script = [{ partial: 'trente' }]; script.finalText = 'trente huit';
  const vosk = fakeVosk(script);
  const stt = new Stt({ vosk, onPartial: () => {}, onFinal: (t) => events.push(t), onError: () => {} });
  stt.start({ modelPath: '/x', grammar: null });
  assert.strictEqual(vosk.log.grammar, null);
  stt.feed(Buffer.alloc(3200));
  await stt.stop();
  assert.deepStrictEqual(events, ['trente huit']);
});

test('Stt : trop de retard = blocs jetés, pas de plantage', async () => {
  const vosk = fakeVosk([]);
  const stt = new Stt({ vosk, onPartial: () => {}, onFinal: () => {}, onError: () => {} });
  stt.start({ modelPath: '/x' });
  for (let i = 0; i < 200; i++) stt.feed(Buffer.alloc(3200));
  assert.ok(stt.dropped > 0);
  await stt.stop();
});

test('findModel : repère un dossier modèle Vosk', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'loto-model-'));
  assert.strictEqual(findModel([root]), null);
  const m = path.join(root, 'vosk-model-small-fr-0.22');
  fs.mkdirSync(path.join(m, 'am'), { recursive: true }); fs.mkdirSync(path.join(m, 'conf'));
  assert.strictEqual(findModel([null, path.join(root, 'absent'), root]), m);
  assert.strictEqual(cleanText(' [unk]  trois  [unk] '), 'trois');
});

test('SegmentMerger : regroupe deux phrases proches, puis une isolée', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const out = [];
  const m = new SegmentMerger((x) => out.push(x), 1500);
  m.push('quatre sept'); t.mock.timers.tick(800);
  m.push('quarante sept'); t.mock.timers.tick(1400);
  assert.deepStrictEqual(out, []);
  t.mock.timers.tick(200);
  assert.deepStrictEqual(out, ['quatre sept quarante sept']);
  m.push('vingt-deux'); t.mock.timers.tick(1500);
  assert.deepStrictEqual(out, ['quatre sept quarante sept', 'vingt-deux']);
  m.push('trois'); m.flush();
  assert.deepStrictEqual(out.slice(-1), ['trois']);
});

test('vocabulary : accents du lexique et expressions', () => {
  const v = vocabulary({ 'le grand père': 90, '_aide': 'x' });
  for (const w of ['zéro', 'quarante', 'vingts', 'père', 'numéro', 'secondes']) assert.ok(v.includes(w), w);
  assert.ok(!v.includes('_aide'));
});
