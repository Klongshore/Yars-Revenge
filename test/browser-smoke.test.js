'use strict';
// Loads the browser scripts into a fake page (fake canvas, fake window)
// and runs the real main loop for a while, to catch errors in the drawing
// and wiring code that the rules tests cannot reach.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');

function fakeContext2d(log) {
  const gradient = { addColorStop() {} };
  return new Proxy({}, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => gradient;
      if (prop === 'measureText') return () => ({ width: 10 });
      return (...args) => {
        log.calls++;
        for (const a of args) {
          if (typeof a === 'number' && !Number.isFinite(a)) log.bad.push(String(prop));
        }
      };
    },
    set(target, prop, value) {
      target[prop] = value;
      return true;
    },
  });
}

function makePage() {
  const listeners = {};
  const canvasListeners = {};
  const log = { calls: 0, bad: [] };
  const ctx2d = fakeContext2d(log);
  const canvas = {
    width: 0,
    height: 0,
    style: {},
    getContext: () => ctx2d,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 560 }),
    addEventListener: (n, f) => { (canvasListeners[n] = canvasListeners[n] || []).push(f); },
  };
  const store = new Map();
  let rafCb = null;
  let now = 0;
  const win = {
    innerWidth: 1200,
    innerHeight: 800,
    addEventListener: (n, f) => { (listeners[n] = listeners[n] || []).push(f); },
    requestAnimationFrame: (cb) => { rafCb = cb; },
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) },
    navigator: { getGamepads: () => [] },
    performance: { now: () => now },
    document: { getElementById: () => canvas, addEventListener() {}, hidden: false },
    Math,
    console,
  };
  win.self = win;
  win.window = win;
  const context = vm.createContext(win);
  for (const f of ['js/game.js', 'js/scores.js', 'js/audio.js', 'js/render.js', 'js/input.js', 'js/main.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), context, { filename: f });
  }
  return {
    win,
    log,
    store,
    frames(n, ms) {
      for (let i = 0; i < n; i++) {
        now += ms || 16.7;
        const cb = rafCb;
        rafCb = null;
        cb(now);
      }
    },
    key(type, code) {
      for (const f of listeners[type] || []) f({ code, repeat: false, preventDefault() {} });
    },
    mouse(type, x, y) {
      for (const f of canvasListeners[type] || []) f({ clientX: x, clientY: y, button: 0, preventDefault() {} });
    },
    touch(type, id, x, y) {
      const t = { identifier: id, clientX: x, clientY: y };
      for (const f of canvasListeners[type] || []) f({ changedTouches: [t], preventDefault() {} });
    },
  };
}

test('given_the_page_when_it_loads_then_the_title_screen_draws_without_errors', () => {
  const p = makePage();
  p.frames(30);
  assert.equal(p.win.Bramblewing.debug.ui.screen, 'title');
  assert.ok(p.log.calls > 100);
  assert.deepEqual(p.log.bad, []);
});

test('given_the_title_when_space_is_pressed_then_a_game_runs_and_draws_cleanly', () => {
  const p = makePage();
  p.frames(40);
  p.key('keydown', 'Space');
  p.key('keyup', 'Space');
  const ui = p.win.Bramblewing.debug.ui;
  assert.equal(ui.screen, 'play');
  // fly around and shoot for a while
  const codes = ['ArrowRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft'];
  for (let i = 0; i < 1500; i++) {
    if (i % 40 === 0) {
      for (const c of codes) p.key('keyup', c);
      p.key('keydown', codes[(i / 40) % 4]);
    }
    if (i % 25 === 0) p.key('keydown', 'Space');
    if (ui.screen === 'entry') p.key('keydown', 'Enter');
    if (ui.screen === 'gameover') break;
    p.frames(1);
  }
  assert.deepEqual(p.log.bad, []);
  assert.ok(p.win.Bramblewing.debug.state.time > 1);
});

test('given_a_game_when_p_is_pressed_then_it_pauses_and_resumes', () => {
  const p = makePage();
  p.frames(40);
  p.key('keydown', 'Enter');
  const dbg = p.win.Bramblewing.debug;
  p.frames(10);
  p.key('keydown', 'KeyP');
  const t = dbg.state.time;
  p.frames(30);
  assert.equal(dbg.ui.screen, 'paused');
  assert.equal(dbg.state.time, t);
  p.key('keydown', 'KeyP');
  p.frames(5);
  assert.equal(dbg.ui.screen, 'play');
  assert.ok(dbg.state.time > t);
});

test('given_m_is_pressed_when_playing_then_sound_is_muted_and_remembered', () => {
  const p = makePage();
  p.frames(5);
  p.key('keydown', 'KeyM');
  assert.equal(p.win.Bramblewing.debug.ui.muted, true);
  assert.equal(p.store.get('bramblewing.muted'), '1');
});

test('given_the_game_ends_with_a_top_score_when_initials_are_typed_then_the_score_is_saved', () => {
  const p = makePage();
  p.frames(40);
  p.key('keydown', 'Enter');
  const dbg = p.win.Bramblewing.debug;
  const G = p.win.Bramblewing.game;
  dbg.state.score = 4321;
  dbg.state.lives = 1;
  G._internal.killHero(dbg.state, 'spore');
  p.frames(200);
  assert.equal(dbg.ui.screen, 'entry');
  p.key('keydown', 'KeyK');
  p.key('keydown', 'KeyE');
  p.key('keydown', 'KeyS');
  p.key('keydown', 'KeyT');
  p.key('keydown', 'Enter');
  assert.equal(dbg.ui.screen, 'gameover');
  const saved = JSON.parse(p.store.get('bramblewing.topScores.v1'));
  assert.equal(saved[0].score, 4321);
  assert.equal(saved[0].name, 'KES');
  p.frames(60);
  assert.deepEqual(p.log.bad, []);
});

test('given_a_touch_screen_when_tapping_then_the_game_starts_and_the_fire_button_shoots', () => {
  const p = makePage();
  p.frames(40);
  p.touch('touchstart', 1, 200, 200);
  p.touch('touchend', 1, 200, 200);
  const dbg = p.win.Bramblewing.debug;
  assert.equal(dbg.ui.screen, 'play');
  p.frames(5);
  assert.equal(dbg.ui.touch, true);
  // steer with one finger toward the top
  p.touch('touchstart', 2, 70, 100);
  p.frames(30);
  assert.ok(dbg.state.hero.y < 280);
  // fire button sits bottom right
  p.touch('touchstart', 3, 730, 490);
  p.frames(1);
  assert.ok(dbg.state.dart, "the fire button shot a dart");
  p.touch('touchend', 3, 730, 490);
  p.touch('touchend', 2, 70, 100);
  p.frames(10);
  assert.deepEqual(p.log.bad, []);
});

test('given_the_mouse_when_it_moves_then_kestra_steers_toward_it', () => {
  const p = makePage();
  p.frames(40);
  p.mouse('mousedown', 400, 300);
  const dbg = p.win.Bramblewing.debug;
  assert.equal(dbg.ui.screen, 'play');
  p.mouse('mousemove', 200, 450);
  p.frames(60);
  assert.ok(dbg.state.hero.x > 100);
  assert.ok(dbg.state.hero.y > 300);
});
