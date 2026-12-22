/* Every sound comes from the orrery: a gear with n teeth sounds the nth undertone, so rhythm ratios are also pitch ratios. */
(function () {
  'use strict';
  let ctx, out, wet, noise; const A = { vol: .6, on: true };
  function boot() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    ctx = new C(); out = ctx.createGain(); const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 5;
    out.connect(comp); comp.connect(ctx.destination);
    const len = ctx.sampleRate * 2.4, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    const rv = ctx.createConvolver(); rv.buffer = ir; wet = ctx.createGain(); wet.gain.value = .32; wet.connect(rv); rv.connect(out);
    noise = ctx.createBuffer(1, ctx.sampleRate * .2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    A.set(A.vol, A.on);
  }
  A.boot = boot;
  A.set = (v, on) => { A.vol = v; A.on = on; if (out) out.gain.setTargetAtTime(on ? v * v * 1.4 : 0, ctx.currentTime, .02); };
  const ok = () => ctx && A.on && ctx.state === 'running' && !document.hidden;
  function tone(f, g, dec, type, pan, when, att) {
    const t = ctx.currentTime + (when || 0), o = ctx.createOscillator(), a = ctx.createGain(); o.type = type || 'sine'; o.frequency.value = f;
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + (att || .004)); a.gain.exponentialRampToValueAtTime(.0001, t + dec);
    let n = a; if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; a.connect(p); n = p; }
    o.connect(a); n.connect(out); n.connect(wet); o.start(t); o.stop(t + dec + .05);
  }
  A.pluck = (gear, i, n, tempo) => {
    if (!ok()) return; const f = 1760 / gear, v = .16 / Math.sqrt(n) * (gear < 3 ? .5 : 1) * (tempo > 4 ? .7 : 1), dec = .35 + gear * .09;
    tone(f, v, dec, 'sine', (i % 2 ? 1 : -1) * i * .07); tone(f * 2.001, v * .28, dec * .5, 'triangle', 0); tone(f * 5.02, v * .05, .09, 'sine', 0);
  };
  A.record = (slot, val) => {
    if (!ok() || !val) return; const t = ctx.currentTime, g = Math.min(1, .35 + val * .2);
    if (slot % 4 === 0) { const o = ctx.createOscillator(), a = ctx.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(48, t + .12); a.gain.setValueAtTime(.3 * g, t); a.gain.exponentialRampToValueAtTime(.001, t + .24); o.connect(a); a.connect(out); o.start(t); o.stop(t + .26); return; }
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), a = ctx.createGain(); s.buffer = noise; f.type = 'bandpass'; f.frequency.value = [0, 7600, 2300, 900][slot % 4]; f.Q.value = [0, .8, 2, 5][slot % 4];
    a.gain.setValueAtTime([0, .07, .12, .3][slot % 4] * g, t); a.gain.exponentialRampToValueAtTime(.001, t + [0, .05, .1, .13][slot % 4]); s.connect(f); f.connect(a); a.connect(out); s.start(t); s.stop(t + .2);
  };
  A.strike = good => { if (!ok()) return; tone(good ? 1320 : 150, good ? .1 : .12, good ? .12 : .1, 'triangle'); };
  A.syzygy = (n, rare) => { if (!ok()) return; const b = 55; [1, 2, 3, 4, 5, 6, 8].slice(0, 3 + Math.min(4, n - 3)).forEach((h, k) => tone(b * h, .13 / (1 + k * .4), 2 + rare * 3, 'sine', (k % 2 ? .4 : -.4), k * .035, .01)); };
  A.comet = n => { if (!ok()) return; for (let k = 0; k <= n; k++) tone(440 * [1, 1.2, 1.5, 2, 2.4, 3, 4, 4.8, 6, 8][k], .08, .6, 'sine', k * .1 - .4, k * .07); };
  A.click = () => { if (ok()) tone(620, .05, .05, 'triangle'); };
  window.MAudio = A;
})();
