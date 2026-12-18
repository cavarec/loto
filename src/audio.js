'use strict';
/* Capture micro côté opérateur : périphérique au choix, 16 kHz mono, envoi des blocs au processus principal. */
const LotoAudio = (() => {
  let ctx = null, stream = null, node = null;

  async function listInputs() {
    // Les libellés ne sont visibles qu'après une première autorisation du micro.
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach((t) => t.stop()); } catch (_) { /* refus : on liste quand même */ }
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((d) => d.kind === 'audioinput').map((d, i) => ({ id: d.deviceId, label: d.label || 'Entrée audio ' + (i + 1) }));
  }

  async function start(deviceId, { processing = true, onPcm, onLevel } = {}) {
    await stop();
    stream = await navigator.mediaDevices.getUserMedia({
      audio: Object.assign({ channelCount: 1, echoCancellation: false, noiseSuppression: processing, autoGainControl: processing },
        deviceId ? { deviceId: { exact: deviceId } } : {}),
    });
    ctx = new AudioContext({ sampleRate: 16000 });
    await ctx.audioWorklet.addModule('audio-worklet.js');
    const src = ctx.createMediaStreamSource(stream);
    node = new AudioWorkletNode(ctx, 'pcm-capture', { numberOfInputs: 1, numberOfOutputs: 0 });
    node.port.onmessage = (e) => { if (onPcm) onPcm(e.data.pcm); if (onLevel) onLevel(e.data.level); };
    src.connect(node);
    if (ctx.state === 'suspended') await ctx.resume();
  }

  async function stop() {
    if (node) { node.port.onmessage = null; node.disconnect(); node = null; }
    if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
    if (ctx) { try { await ctx.close(); } catch (_) { /* ignore */ } ctx = null; }
  }

  return { listInputs, start, stop };
})();
