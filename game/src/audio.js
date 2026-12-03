// Web Audio synth only — no audio files. Engine hum, skid, boost, countdown
// beeps, rain hiss and a finish fanfare, all generated at run time.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let rainGain = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    // Engine: two detuned saws through a low-pass, pitch follows speed.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    const engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'square';
    engineOsc2.frequency.value = 28;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter);
    engineOsc2.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
    engineOsc2.start();
    // Rain: looped filtered noise.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const rain = ctx.createBufferSource();
    rain.buffer = buf;
    rain.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 2400;
    rainFilter.Q.value = 0.4;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0.015;
    rain.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(ctx.destination);
    rain.start();
    started = true;
    return ctx;
  }

  function beep(freq, dur, type, vol, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = type || 'sine';
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol || 0.2, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    get started() { return started; },
    setEngine(speedNorm, boosting) {
      if (!ctx || muted || !engineGain) return;
      const target = 0.05 + speedNorm * 0.09 + (boosting ? 0.03 : 0);
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(55 + speedNorm * 190 + (boosting ? 60 : 0), ctx.currentTime, 0.08);
    },
    skid(amount) {
      if (!ctx || muted || amount <= 0.05) return;
      const len = ctx.sampleRate * 0.12;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const f = ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 1400;
      const g = ctx.createGain();
      g.gain.value = amount * 0.12;
      src.connect(f); f.connect(g); g.connect(ctx.destination);
      src.start();
    },
    boost() {
      if (!ctx || muted) return;
      const len = ctx.sampleRate * 0.5;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (i / len);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(400, ctx.currentTime);
      f.frequency.exponentialRampToValueAtTime(3200, ctx.currentTime + 0.45);
      const g = ctx.createGain();
      g.gain.value = 0.22;
      src.connect(f); f.connect(g); g.connect(ctx.destination);
      src.start();
    },
    count(final) { beep(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.18); },
    scrape() { beep(140, 0.12, 'sawtooth', 0.1); },
    fanfare() {
      [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.35, 'triangle', 0.22, i * 0.13));
    },
    toggleMute() {
      muted = !muted;
      if (engineGain && ctx) engineGain.gain.setTargetAtTime(muted ? 0 : 0.06, ctx.currentTime, 0.05);
      if (rainGain && ctx) rainGain.gain.setTargetAtTime(muted ? 0 : 0.015, ctx.currentTime, 0.05);
      return muted;
    },
  };
}
