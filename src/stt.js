'use strict';
/* Reconnaissance vocale locale (Vosk) pilotée depuis le processus principal.
 * Reçoit des blocs PCM 16 bits mono 16 kHz, émet des textes partiels et finals.
 * `vosk` est injectable pour les tests (faux moteur). */
const fs = require('fs');
const path = require('path');

const MAX_PENDING = 60; // ~6 s de retard : au-delà on jette des blocs plutôt que d'accumuler

// Un dossier de modèle Vosk contient les sous-dossiers "am" et "conf".
function isModelDir(dir) {
  try { return fs.existsSync(path.join(dir, 'am')) && fs.existsSync(path.join(dir, 'conf')); } catch (_) { return false; }
}

function findModel(dirs) {
  for (const dir of dirs) {
    if (!dir || !fs.existsSync(dir)) continue;
    if (isModelDir(dir)) return dir;
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { /* ignore */ }
    for (const e of entries) {
      if (e.isDirectory() && /fr/i.test(e.name) && isModelDir(path.join(dir, e.name))) return path.join(dir, e.name);
    }
    for (const e of entries) {
      if (e.isDirectory() && isModelDir(path.join(dir, e.name))) return path.join(dir, e.name);
    }
  }
  return null;
}

function cleanText(t) {
  return String(t || '').replace(/\[unk\]/g, ' ').replace(/\s+/g, ' ').trim();
}

class Stt {
  /** @param {{vosk?:object, onPartial:(t:string)=>void, onFinal:(t:string)=>void, onError:(m:string)=>void}} opts */
  constructor(opts) {
    this.opts = opts;
    this.model = null;
    this.rec = null;
    this.chain = Promise.resolve();
    this.pending = 0;
    this.lastPartial = '';
    this.dropped = 0;
  }

  get running() { return !!this.rec; }

  start({ modelPath, grammar }) {
    const vosk = this.opts.vosk || require('vosk-koffi');
    if (vosk.setLogLevel) vosk.setLogLevel(-1);
    this.model = new vosk.Model(modelPath);
    if (this.model.handle === null) { this.model = null; throw new Error('modèle invalide ou incomplet : ' + modelPath); }
    const params = { model: this.model, sampleRate: 16000 };
    if (grammar && grammar.length) params.grammar = grammar.concat(['[unk]']);
    this.rec = new vosk.Recognizer(params);
    this.lastPartial = '';
    this.dropped = 0;
  }

  feed(buf) {
    if (!this.rec) return;
    if (this.pending >= MAX_PENDING) { this.dropped++; return; }
    this.pending++;
    this.chain = this.chain.then(async () => {
      if (!this.rec) return;
      const endpoint = await this.rec.acceptWaveformAsync(buf);
      if (endpoint) {
        const text = cleanText(this.rec.result().text);
        this.lastPartial = '';
        if (text) this.opts.onFinal(text);
      } else {
        const text = cleanText(this.rec.partialResult().partial);
        if (text !== this.lastPartial) { this.lastPartial = text; this.opts.onPartial(text); }
      }
    }).catch((err) => this.opts.onError(String(err && err.message || err)))
      .finally(() => { this.pending--; });
  }

  async stop() {
    await this.chain;
    if (this.rec) {
      try {
        const text = cleanText(this.rec.finalResult().text);
        if (text) this.opts.onFinal(text);
      } catch (_) { /* ignore */ }
      try { this.rec.free(); } catch (_) { /* ignore */ }
    }
    if (this.model) { try { this.model.free(); } catch (_) { /* ignore */ } }
    this.rec = null; this.model = null;
  }
}

module.exports = { Stt, findModel, isModelDir, cleanText };
