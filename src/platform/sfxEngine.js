// Procedural + sample layering on WebAudio. Takes any BaseAudioContext so tests can render offline.
export function makeNoise(ctx, secs = 2) {
  const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * secs), ctx.sampleRate), d = b.getChannelData(0);
  let s = 1234567; // deterministic noise (no Math.random): offline renders are reproducible
  for (let i = 0; i < d.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; d[i] = (s / 4294967296) * 2 - 1; }
  return b;
}
const env = (g, t, a, d, peak) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };

// Soft-clip curve: turns sub-bass into audible 2nd/3rd harmonics (phone speakers cannot play < ~150 Hz).
const curve = (() => { const n = 1024, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(x * 4) / Math.tanh(4); } return c; })();

export function createEngine(ctx, dest, buffers, noise) {
  const out = (node, g) => { node.connect(g); g.connect(dest); };
  const noiseSrc = (t, dur) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.start(t, 0.1 * (t % 1)); s.stop(t + dur + 0.05); return s; };
  const SYN = {
    // Low thump + upper harmonics so it reads on small speakers.
    boom(t, o) {
      const dur = o.dur ?? 0.7, f0 = o.f0 ?? 110;
      const osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.setValueAtTime(f0 * 2, t); osc.frequency.exponentialRampToValueAtTime(Math.max(28, f0 * 0.35), t + dur);
      const sh = ctx.createWaveShaper(); sh.curve = curve; const g = ctx.createGain(); env(g, t, 0.004, dur, (o.gain ?? 1) * 0.9);
      osc.connect(sh); out(sh, g); osc.start(t); osc.stop(t + dur + 0.05);
      const nz = noiseSrc(t, dur * 0.6), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2400, t); lp.frequency.exponentialRampToValueAtTime(180, t + dur * 0.6);
      const g2 = ctx.createGain(); env(g2, t, 0.002, dur * 0.55, (o.gain ?? 1) * 0.7); nz.connect(lp); out(lp, g2);
    },
    thud(t, o) { // short, punchy, mid-heavy impact
      const f = o.f0 ?? 170, osc = ctx.createOscillator(); osc.type = 'triangle'; osc.frequency.setValueAtTime(f, t); osc.frequency.exponentialRampToValueAtTime(f * 0.4, t + 0.12);
      const sh = ctx.createWaveShaper(); sh.curve = curve; const g = ctx.createGain(); env(g, t, 0.002, o.dur ?? 0.16, (o.gain ?? 1) * 0.8);
      osc.connect(sh); out(sh, g); osc.start(t); osc.stop(t + 0.3);
      const nz = noiseSrc(t, 0.06), hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 1800; hp.Q.value = 0.8;
      const g2 = ctx.createGain(); env(g2, t, 0.001, 0.05, (o.gain ?? 1) * 0.55); nz.connect(hp); out(hp, g2);
    },
    rumble(t, o) {
      const dur = o.dur ?? 1.2, nz = noiseSrc(t, dur), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2;
      lp.frequency.setValueAtTime(420, t); lp.frequency.exponentialRampToValueAtTime(70, t + dur);
      const sh = ctx.createWaveShaper(); sh.curve = curve; const g = ctx.createGain(); env(g, t, 0.03, dur, (o.gain ?? 1) * 0.8);
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 17; lg.gain.value = 0.35; lfo.connect(lg); lg.connect(g.gain); lfo.start(t); lfo.stop(t + dur + 0.1);
      nz.connect(lp); lp.connect(sh); out(sh, g);
    },
    whoosh(t, o) {
      const dur = o.dur ?? 0.4, nz = noiseSrc(t, dur), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = o.q ?? 1.4;
      bp.frequency.setValueAtTime(o.from ?? 400, t); bp.frequency.exponentialRampToValueAtTime(o.to ?? 3000, t + dur);
      const g = ctx.createGain(); env(g, t, dur * 0.35, dur * 0.65, (o.gain ?? 1) * 0.8); nz.connect(bp); out(bp, g);
    },
    crackle(t, o) { // fire / sizzle: sparse random clicks
      const dur = o.dur ?? 0.8, n = Math.floor(dur * 40);
      for (let i = 0; i < n; i++) {
        const tt = t + (i / n) * dur + ((i * 7919) % 100) / 100 * (dur / n), s = ctx.createBufferSource(); s.buffer = noise; s.start(tt, (i * 0.137) % 1.5, 0.012);
        const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1500 + (i * 331) % 3000; const g = ctx.createGain(); g.gain.value = (o.gain ?? 1) * 0.35 * (1 - i / n);
        s.connect(hp); out(hp, g);
      }
    },
    shatter(t, o) {
      for (let i = 0; i < 7; i++) {
        const osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.value = 2200 + ((i * 977) % 4200); const g = ctx.createGain(); env(g, t + i * 0.012, 0.002, 0.18 + (i % 3) * 0.08, (o.gain ?? 1) * 0.22);
        osc.connect(g); g.connect(dest); osc.start(t + i * 0.012); osc.stop(t + 0.7);
      }
      const nz = noiseSrc(t, 0.25), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 4500; const g = ctx.createGain(); env(g, t, 0.001, 0.2, (o.gain ?? 1) * 0.5); nz.connect(hp); out(hp, g);
    },
    zap(t, o) {
      const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.setValueAtTime(o.f0 ?? 1800, t); osc.frequency.exponentialRampToValueAtTime(o.f1 ?? 140, t + (o.dur ?? 0.22));
      const g = ctx.createGain(); env(g, t, 0.003, o.dur ?? 0.22, (o.gain ?? 1) * 0.5); osc.connect(g); g.connect(dest); osc.start(t); osc.stop(t + 0.5);
    },
    chime(t, o) {
      const base = o.f0 ?? 660;
      [1, 1.5, 2, 3].forEach((m, i) => { const osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.value = base * m; const g = ctx.createGain(); env(g, t + i * 0.04, 0.005, (o.dur ?? 0.6) / (1 + i * 0.4), (o.gain ?? 1) * 0.28 / (1 + i * 0.3)); osc.connect(g); g.connect(dest); osc.start(t + i * 0.04); osc.stop(t + 1.2); });
    },
    hiss(t, o) {
      const dur = o.dur ?? 0.5, nz = noiseSrc(t, dur), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = o.f0 ?? 3500;
      const g = ctx.createGain(); env(g, t, dur * 0.2, dur * 0.8, (o.gain ?? 1) * 0.5); nz.connect(hp); out(hp, g);
    },
  };
  function layer(L, t0) {
    const t = t0 + (L.delay || 0);
    if (L.sample) {
      const b = buffers.get(L.sample); if (!b) return;
      const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = L.rate || 1;
      const g = ctx.createGain(); g.gain.value = (L.gain ?? 1) * (b._gain || 1);
      s.connect(g);
      if (L.enhance) { const sh = ctx.createWaveShaper(); sh.curve = curve; const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 170; const eg = ctx.createGain(); eg.gain.value = L.enhance; g.connect(sh); sh.connect(hp); hp.connect(eg); eg.connect(dest); }
      g.connect(dest); s.start(t);
    } else if (SYN[L.synth]) SYN[L.synth](t, L);
  }
  return { play(layers, t0) { for (const L of layers) layer(L, t0); } };
}

// Linear-gain to bring a decoded sample to a target RMS (dBFS), measured on its non-silent part.
export function sampleGain(buf, targetDb = -15, maxGain = 4) {
  const d = buf.getChannelData(0); let sum = 0, n = 0;
  for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > 0.002) { sum += d[i] * d[i]; n++; }
  if (!n) return 1;
  const db = 10 * Math.log10(sum / n + 1e-12);
  return Math.min(maxGain, Math.pow(10, (targetDb - db) / 20));
}
