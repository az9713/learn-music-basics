/** Piano-like tones and rhythm clicks from Web Audio. Nothing plays until a gesture. */

export function createAudio() {
  let ctx = null;
  let master = null;
  let failed = false;
  let noise = null;
  const live = new Set();
  const listeners = new Set();
  let clockOverride = null;

  function state() {
    if (failed) return 'unsupported';
    if (!ctx) return 'locked';
    return ctx.state === 'running' ? 'running' : 'locked';
  }

  function emit() {
    const next = state();
    listeners.forEach((fn) => {
      try { fn(next); } catch { /* ignore listener errors */ }
    });
  }

  function ensure() {
    if (failed) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      failed = true;
      emit();
      return null;
    }
    if (!ctx) {
      try {
        ctx = new AudioCtx();
        master = ctx.createGain();
        master.gain.value = 0.85;
        master.connect(ctx.destination);
      } catch {
        failed = true;
        emit();
        return null;
      }
    }
    return ctx;
  }

  function noiseBuffer() {
    if (noise || !ctx) return noise;
    const length = Math.max(1, Math.floor(ctx.sampleRate * 0.05));
    noise = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    return noise;
  }

  function unlock() {
    const current = ensure();
    if (!current) return Promise.resolve(false);
    let pending = Promise.resolve();
    if (current.state === 'suspended') pending = current.resume().catch(() => {});
    return pending.then(() => {
      emit();
      return current.state === 'running';
    });
  }

  function play(midi, { duration = 1.05, velocity = 0.85, when = 0, hold = false } = {}) {
    const current = ensure();
    if (!current || !master) return { stop() {} };
    const start = current.currentTime + Math.max(0, when);
    const freq = 440 * 2 ** ((midi - 69) / 12);
    const voiceGain = current.createGain();
    const filter = current.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(4800, 980 + midi * 26), start);
    filter.Q.value = 0.65;
    voiceGain.connect(filter);
    filter.connect(master);

    const peak = Math.max(0.001, 0.2 * Math.max(0.05, Math.min(1, velocity)));
    const sustain = Math.max(0.0001, peak * 0.46);
    const length = Math.max(0.12, duration);
    voiceGain.gain.setValueAtTime(0.0001, start);
    voiceGain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
    if (hold) voiceGain.gain.exponentialRampToValueAtTime(sustain, start + 0.18);
    else {
      voiceGain.gain.exponentialRampToValueAtTime(sustain, start + Math.min(0.18, length * 0.3));
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    }

    const partials = [1, 2.002, 3.004, 4.007];
    const amps = [1, 0.32, 0.15, 0.06];
    const brightness = Math.max(0.22, 1 - Math.max(0, midi - 52) / 55);
    const oscs = partials.map((ratio, index) => {
      const osc = current.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * ratio, start);
      const gain = current.createGain();
      gain.gain.value = amps[index] * (index === 0 ? 1 : brightness);
      osc.connect(gain);
      gain.connect(voiceGain);
      osc.start(start);
      osc.stop(start + (hold ? 7.5 : length) + 0.15);
      return osc;
    });

    try {
      const buffer = noiseBuffer();
      if (buffer) {
        const src = current.createBufferSource();
        src.buffer = buffer;
        const ng = current.createGain();
        ng.gain.setValueAtTime(Math.max(0.0001, velocity * 0.14), start);
        ng.gain.exponentialRampToValueAtTime(0.0001, start + 0.03);
        const hp = current.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 1500;
        src.connect(hp);
        hp.connect(ng);
        ng.connect(filter);
        src.start(start);
        src.stop(start + 0.04);
      }
    } catch { /* the hammer tick is optional */ }

    let stopped = false;
    const voice = {
      stop(at) {
        if (stopped) return;
        stopped = true;
        live.delete(voice);
        const time = Math.max(current.currentTime, at || current.currentTime);
        try {
          voiceGain.gain.cancelScheduledValues(time);
          voiceGain.gain.setValueAtTime(sustain, time);
          voiceGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.08);
        } catch { /* context may already be closed */ }
        oscs.forEach((osc) => {
          try { osc.stop(time + 0.1); } catch { /* already stopped */ }
        });
      },
    };
    live.add(voice);
    if (!hold) {
      const end = start + length;
      const timer = setTimeout(() => voice.stop(end), Math.max(0, (end - current.currentTime) * 1000) + 40);
      const original = voice.stop.bind(voice);
      voice.stop = (at) => {
        clearTimeout(timer);
        original(at);
      };
    }
    return voice;
  }

  function tick(when = 0, accent = false) {
    const current = ensure();
    if (!current || !master) return;
    const start = current.currentTime + Math.max(0, when);
    const osc = current.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(accent ? 1280 : 860, start);
    const gain = current.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(accent ? 0.15 : 0.09, start + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.05);
    const hp = current.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 480;
    osc.connect(hp);
    hp.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + 0.06);
  }

  function stopAll() {
    [...live].forEach((voice) => voice.stop());
  }

  function clock() {
    if (clockOverride) return clockOverride();
    if (ctx) return ctx.currentTime;
    return performance.now() / 1000;
  }

  return {
    unlock,
    play,
    tick,
    stopAll,
    clock,
    setClock(fn) { clockOverride = typeof fn === 'function' ? fn : null; },
    state,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
