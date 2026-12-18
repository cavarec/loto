// AudioWorklet : convertit le flux micro (mono) en blocs PCM 16 bits et mesure le niveau.
class PcmCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Int16Array(1600); // 100 ms à 16 kHz
    this.pos = 0;
    this.peak = 0;
    this.count = 0;
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      const s = Math.max(-1, Math.min(1, ch[i]));
      const a = Math.abs(s);
      if (a > this.peak) this.peak = a;
      this.buf[this.pos++] = s < 0 ? s * 0x8000 : s * 0x7fff;
      if (this.pos === this.buf.length) {
        const out = this.buf.slice().buffer;
        this.port.postMessage({ pcm: out, level: this.peak }, [out]);
        this.pos = 0; this.peak = 0;
      }
    }
    return true;
  }
}
registerProcessor('pcm-capture', PcmCapture);
