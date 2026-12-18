/* Regroupe les phrases finales reconnues à quelques instants d'intervalle.
 * Ex. « quatre sept » puis « quarante sept » (petite pause) -> « quatre sept quarante sept ». */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.LotoMerger = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  class SegmentMerger {
    /** @param {(text:string)=>void} emit @param {number} windowMs @param {{setTimeout?:Function, clearTimeout?:Function}} timers */
    constructor(emit, windowMs, timers) {
      this.emit = emit;
      this.windowMs = windowMs;
      // Appels sans `this` : setTimeout appelé comme méthode d'un autre objet est refusé par le navigateur.
      const set = (timers && timers.setTimeout) || setTimeout;
      const clear = (timers && timers.clearTimeout) || clearTimeout;
      this.set = (fn, ms) => set(fn, ms);
      this.clear = (id) => clear(id);
      this.parts = [];
      this.timer = null;
    }
    push(text) {
      text = String(text || '').trim();
      if (!text) return;
      this.parts.push(text);
      if (this.timer !== null) this.clear(this.timer);
      this.timer = this.set(() => this.flush(), this.windowMs);
    }
    flush() {
      if (this.timer !== null) { this.clear(this.timer); this.timer = null; }
      if (!this.parts.length) return;
      const text = this.parts.join(' ');
      this.parts = [];
      this.emit(text);
    }
  }
  return { SegmentMerger };
});
