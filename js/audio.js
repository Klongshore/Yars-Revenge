/*
 * Bramblewing - sound effects, made on the fly with the Web Audio API
 * (no sound files). Sound starts after the first key press, click or tap,
 * because browsers block audio until then.
 */
(function (root) {
  'use strict';

  let ctx = null;
  let master = null;
  let muted = false;
  let noiseBuf = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
    } catch (e) {
      return false;
    }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.35;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }

  function tone(type, f0, f1, dur, vol, delay) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function noise(dur, vol, filterFrom, filterTo, delay) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + (delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(filterFrom, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, filterTo), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  const SOUNDS = {
    bite() { tone('square', 330, 180, 0.07, 0.18); },
    dart() { tone('triangle', 1400, 700, 0.08, 0.12); },
    cellShot() { noise(0.12, 0.25, 3000, 400); tone('square', 520, 260, 0.06, 0.08); },
    lanceBlocked() { noise(0.2, 0.3, 2500, 200); },
    nudge() { tone('sine', 160, 240, 0.12, 0.25); },
    ping() { tone('sine', 1800, 1800, 0.05, 0.08); },
    blocked() { tone('sine', 240, 200, 0.06, 0.1); },
    lanceReady() {
      tone('sine', 523, 523, 0.18, 0.18);
      tone('sine', 659, 659, 0.18, 0.18, 0.08);
      tone('sine', 784, 784, 0.3, 0.2, 0.16);
    },
    lanceFire() { tone('sawtooth', 200, 1600, 0.35, 0.18); noise(0.35, 0.12, 6000, 800); },
    whirlWarn() {
      for (let i = 0; i < 6; i++) tone('triangle', i % 2 ? 300 : 380, null, 0.12, 0.15, i * 0.2);
    },
    whirlLaunch() { tone('sawtooth', 900, 120, 0.6, 0.18); },
    enemyDown() {
      noise(1.2, 0.5, 4000, 60);
      tone('sine', 120, 40, 1.0, 0.4);
      [523, 659, 784, 1046].forEach((f, i) => tone('triangle', f, f, 0.25, 0.15, 0.5 + i * 0.12));
    },
    death() {
      noise(0.6, 0.35, 2000, 100);
      tone('square', 600, 60, 0.9, 0.18);
    },
    extraLife() { [784, 988, 1175, 1568].forEach((f, i) => tone('square', f, f, 0.1, 0.1, i * 0.08)); },
    levelStart() { [392, 523, 659].forEach((f, i) => tone('triangle', f, f, 0.14, 0.12, i * 0.1)); },
    gameOver() { [392, 330, 262, 196].forEach((f, i) => tone('triangle', f, f * 0.98, 0.35, 0.16, i * 0.3)); },
    start() { [523, 784].forEach((f, i) => tone('triangle', f, f, 0.12, 0.12, i * 0.08)); },
  };

  function play(name) {
    const fn = SOUNDS[name];
    if (fn && ctx && !muted) fn();
  }

  function setMuted(m) {
    muted = !!m;
    if (master) master.gain.value = muted ? 0 : 0.35;
  }

  root.Bramblewing = root.Bramblewing || {};
  root.Bramblewing.audio = {
    unlock: ensure,
    play,
    setMuted,
    isMuted: () => muted,
    toggle() { setMuted(!muted); return muted; },
    names: Object.keys(SOUNDS),
  };
})(typeof self !== 'undefined' ? self : this);
