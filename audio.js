'use strict';

(function (root) {
  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (muted) return null;
    const AudioCtx = root.AudioContext || root.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      try { ctx = new AudioCtx(); } catch { return null; }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, duration, type = 'triangle', gainPeak = 0.05, slideTo = null) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  const audio = {
    isMuted: () => muted,
    setMuted(val) {
      muted = Boolean(val);
      if (muted && ctx && ctx.state === 'running') {
        try { ctx.suspend().catch(() => {}); } catch {}
      }
    },
    release() {
      if (!ctx) return;
      const target = ctx;
      ctx = null;
      try {
        if (typeof target.close === 'function') target.close().catch(() => {});
        else if (typeof target.suspend === 'function') target.suspend().catch(() => {});
      } catch {}
    },
    move() { tone(240, 0.035, 'triangle', 0.035); },
    rotate() { tone(360, 0.045, 'triangle', 0.04, 440); },
    drop() { tone(180, 0.06, 'sine', 0.05, 120); },
    chain(count) {
      const notes = [440, 554, 659, 880, 1046];
      const steps = Math.min(notes.length, Math.max(1, count));
      for (let i = 0; i < steps; i++) {
        setTimeout(() => tone(notes[i], 0.09, 'square', 0.045), i * 65);
      }
    },
    gameOver() {
      tone(300, 0.14, 'sawtooth', 0.055, 180);
      setTimeout(() => tone(170, 0.2, 'sawtooth', 0.055, 90), 120);
    }
  };

  if (typeof root.addEventListener === 'function') {
    root.addEventListener('pagehide', () => audio.release());
  }

  root.TwinDropAudio = audio;
})(typeof globalThis !== 'undefined' ? globalThis : window);
