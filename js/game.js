/*
 * Bramblewing - game rules.
 *
 * Pure game logic with no DOM access, so it runs both in the browser
 * (as a classic script that sets window.Bramblewing.game) and in Node
 * (require('./js/game.js')) for the automated tests.
 */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.Bramblewing = root.Bramblewing || {};
    root.Bramblewing.game = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const W = 800;
  const H = 560;

  const CONFIG = Object.freeze({
    width: W,
    height: H,
    // The Dewveil: a band of drifting dew. Kestra is safe from the spore
    // inside it, but cannot shoot while in it.
    dew: { x: 300, w: 84 },
    hero: { r: 11, speed: 215, startX: 70, biteBounce: 26, biteCooldown: 0.14, invuln: 1.8 },
    dart: { speed: 560, r: 3 },
    fort: { cols: 7, rows: 18, cell: 20, x: 616, amp: 75 },
    // Rotcap sits in a hollow of the bramble, in cell units from the hedge's top-left.
    rotcap: { col: 4.5, row: 9, r: 17, hollow: 1.75 },
    lance: { x: 10, w: 30, h: 12, charge: 5 },
    spore: { r: 7 },
    whirl: { r: 16, wind: 1.4 },
    scoring: {
      bite: 60,
      shoot: 80,
      rotcapRest: 1000,
      rotcapWinding: 2000,
      whirlFlying: 6000,
      clearPerLevel: 500,
    },
    lives: { start: 3, max: 9, first: 10000, every: 20000 },
    timers: { death: 1.8, clear: 3.0 },
  });

  const PATTERNS = ['crescent', 'weave', 'knot'];

  // ---------------------------------------------------------------- helpers

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function mod(n, m) {
    return ((n % m) + m) % m;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function circleRect(cx, cy, r, rx, ry, rw, rh) {
    const nx = clamp(cx, rx, rx + rw);
    const ny = clamp(cy, ry, ry + rh);
    const dx = cx - nx;
    const dy = cy - ny;
    return dx * dx + dy * dy < r * r;
  }

  function rectRect(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  function dist2(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  }

  // ------------------------------------------------------- level settings

  function levelParams(level) {
    const n = Math.max(1, level) - 1;
    return {
      pattern: PATTERNS[n % PATTERNS.length],
      sporeSpeed: Math.min(140, 45 + 8 * n),
      whirlInterval: Math.max(3.5, 10 - 0.75 * n),
      whirlSpeed: Math.min(460, 255 + 16 * n),
      whirlTurn: level >= 4 ? Math.min(1.8, 0.5 * (level - 3)) : 0,
      lanceSpeed: Math.min(820, 640 + 15 * n),
      swaySpeed: Math.min(0.9, 0.3 + 0.06 * n),
      weaveStep: Math.max(0.1, 0.42 - 0.03 * n),
    };
  }

  // Which cells of the hedge start filled for a pattern.
  function buildCells(pattern) {
    const { cols, rows } = CONFIG.fort;
    const rc = CONFIG.rotcap;
    const cells = [];
    for (let r = 0; r < rows; r++) {
      const row = [];
      for (let c = 0; c < cols; c++) {
        const cx = c + 0.5;
        const cy = r + 0.5;
        const ex = (cx - 4.6) / 4.4;
        const ey = (cy - 9) / 9.2;
        let on = ex * ex + ey * ey <= 1;
        const hollow = Math.hypot(cx - rc.col, cy - rc.row) < rc.hollow;
        if (hollow) on = false;
        if (on && pattern === 'knot' && (r + c) % 3 === 0) on = false;
        row.push(on);
      }
      cells.push(row);
    }
    return cells;
  }

  function countCells(s) {
    let n = 0;
    for (const row of s.fort.cells) for (const v of row) if (v) n++;
    return n;
  }

  // ------------------------------------------------------------- creation

  function createGame(opts) {
    opts = opts || {};
    const seed = opts.seed === undefined ? (Date.now() & 0xffffffff) : opts.seed;
    const s = {
      seed,
      rng: mulberry32(seed),
      time: 0,
      level: opts.level || 1,
      score: 0,
      lives: CONFIG.lives.start,
      nextLifeAt: CONFIG.lives.first,
      phase: 'play', // play | dying | clear | gameover
      timer: 0,
      params: null,
      hero: { x: CONFIG.hero.startX, y: H / 2, fx: 1, fy: 0, biteCooldown: 0, invuln: 0, moving: false },
      dart: null,
      lance: { state: 'idle', x: CONFIG.lance.x, y: H / 2, vx: 0 },
      charge: 0,
      spore: { x: 0, y: 0 },
      fort: { cells: [], off: [], top: 0, phase: 0, weaveTimer: 0 },
      rotcap: { alive: true },
      whirl: { state: 'home', timer: 0, x: 0, y: 0, vx: 0, vy: 0, spin: 0 },
      lastKill: null,
      events: [],
    };
    setupLevel(s);
    return s;
  }

  function setupLevel(s) {
    s.params = levelParams(s.level);
    const f = s.fort;
    f.cells = buildCells(s.params.pattern);
    f.off = new Array(CONFIG.fort.rows).fill(0);
    f.phase = 0;
    f.weaveTimer = s.params.weaveStep;
    updateFortTop(s);
    s.rotcap.alive = true;
    resetRound(s);
  }

  // Puts the hero, lance, spore and whirl back to their starting spots.
  function resetRound(s) {
    const h = s.hero;
    h.x = CONFIG.hero.startX;
    h.y = H / 2;
    h.fx = 1;
    h.fy = 0;
    h.biteCooldown = 0;
    h.invuln = CONFIG.hero.invuln;
    s.dart = null;
    s.lance.state = 'idle';
    s.lance.vx = 0;
    s.charge = 0;
    const p = rotcapPos(s);
    s.spore.x = p.x;
    s.spore.y = p.y;
    s.whirl.state = 'home';
    s.whirl.timer = whirlDelay(s);
    s.whirl.spin = 0;
  }

  function whirlDelay(s) {
    return s.params.whirlInterval * (0.8 + 0.4 * s.rng());
  }

  // --------------------------------------------------------------- queries

  function updateFortTop(s) {
    const { rows, cell, amp } = CONFIG.fort;
    const cy = H / 2 + Math.sin(s.fort.phase) * amp;
    s.fort.top = cy - (rows * cell) / 2;
  }

  function rotcapPos(s) {
    const { cell, x } = CONFIG.fort;
    return { x: x + CONFIG.rotcap.col * cell, y: s.fort.top + CONFIG.rotcap.row * cell };
  }

  // Calls fn(row, baseCol, x, y) for each live cell, where x/y is its
  // top-left on screen. Stops early if fn returns true.
  function forEachCell(s, fn) {
    const { cols, rows, cell, x } = CONFIG.fort;
    const f = s.fort;
    for (let r = 0; r < rows; r++) {
      const row = f.cells[r];
      for (let c = 0; c < cols; c++) {
        if (!row[c]) continue;
        const dc = mod(c + f.off[r], cols);
        if (fn(r, c, x + dc * cell, f.top + r * cell) === true) return true;
      }
    }
    return false;
  }

  function findCellCircle(s, cx, cy, r) {
    const cs = CONFIG.fort.cell;
    let hit = null;
    forEachCell(s, (row, col, x, y) => {
      if (circleRect(cx, cy, r, x, y, cs, cs)) {
        hit = { row, col, x, y };
        return true;
      }
      return false;
    });
    return hit;
  }

  function findCellRect(s, rx, ry, rw, rh) {
    const cs = CONFIG.fort.cell;
    let hit = null;
    let best = Infinity;
    forEachCell(s, (row, col, x, y) => {
      if (rectRect(rx, ry, rw, rh, x, y, cs, cs) && x < best) {
        best = x;
        hit = { row, col, x, y };
      }
      return false;
    });
    return hit;
  }

  function inDew(x) {
    return x >= CONFIG.dew.x && x <= CONFIG.dew.x + CONFIG.dew.w;
  }

  function heroInDew(s) {
    return inDew(s.hero.x);
  }

  // Where the enemy is right now, or null if it is gone.
  function enemyPos(s) {
    if (!s.rotcap.alive) return null;
    if (s.whirl.state === 'flying') return { x: s.whirl.x, y: s.whirl.y, r: CONFIG.whirl.r };
    const p = rotcapPos(s);
    return { x: p.x, y: p.y, r: CONFIG.rotcap.r };
  }

  // ---------------------------------------------------------------- scoring

  function emit(s, type, extra) {
    s.events.push(Object.assign({ type }, extra || {}));
  }

  function addScore(s, points, x, y) {
    s.score += points;
    if (x !== undefined) emit(s, 'points', { points, x, y });
    while (s.score >= s.nextLifeAt) {
      if (s.lives < CONFIG.lives.max) {
        s.lives++;
        emit(s, 'extraLife');
      }
      s.nextLifeAt += CONFIG.lives.every;
    }
  }

  function addCharge(s, n) {
    if (s.lance.state !== 'idle') return;
    s.charge = Math.min(CONFIG.lance.charge, s.charge + n);
    if (s.charge >= CONFIG.lance.charge) {
      s.lance.state = 'ready';
      s.lance.x = CONFIG.lance.x;
      s.lance.y = s.hero.y;
      emit(s, 'lanceReady');
    }
  }

  function removeCell(s, row, col) {
    s.fort.cells[row][col] = false;
  }

  // ---------------------------------------------------------------- update

  function step(s, input, dt) {
    input = input || {};
    s.time += dt;
    if (s.phase === 'gameover') return s;

    updateFort(s, dt);

    if (s.phase === 'dying') {
      s.timer -= dt;
      if (s.timer <= 0) afterDeath(s);
      return s;
    }
    if (s.phase === 'clear') {
      s.timer -= dt;
      if (s.timer <= 0) nextLevel(s);
      return s;
    }

    updateHero(s, input, dt);
    if (s.phase !== 'play') return s;
    if (input.fire) fire(s);
    updateDart(s, dt);
    updateLance(s, dt);
    if (s.phase !== 'play') return s;
    updateSpore(s, dt);
    if (s.phase !== 'play') return s;
    updateWhirl(s, dt);
    return s;
  }

  function updateFort(s, dt) {
    const f = s.fort;
    f.phase += dt * s.params.swaySpeed;
    updateFortTop(s);
    const pattern = s.params.pattern;
    if (pattern === 'crescent') return;
    f.weaveTimer -= dt;
    const stepTime = pattern === 'knot' ? s.params.weaveStep * 2 : s.params.weaveStep;
    while (f.weaveTimer <= 0) {
      f.weaveTimer += stepTime;
      for (let r = 0; r < CONFIG.fort.rows; r++) {
        let dir;
        if (pattern === 'weave') dir = r % 2 === 0 ? 1 : -1;
        else dir = (r >> 1) % 2 === 0 ? 1 : -1;
        f.off[r] = mod(f.off[r] + dir, CONFIG.fort.cols);
      }
    }
  }

  function updateHero(s, input, dt) {
    const h = s.hero;
    const cfg = CONFIG.hero;
    let dx = Number(input.dx) || 0;
    let dy = Number(input.dy) || 0;
    const mag = Math.hypot(dx, dy);
    if (mag > 1) {
      dx /= mag;
      dy /= mag;
    }
    h.moving = mag > 0.05;
    if (mag > 0.2) {
      const m = Math.hypot(dx, dy);
      h.fx = dx / m;
      h.fy = dy / m;
    }
    if (h.biteCooldown > 0) h.biteCooldown -= dt;
    if (h.invuln > 0) h.invuln -= dt;

    const px = h.x;
    const py = h.y;
    h.x = clamp(h.x + dx * cfg.speed * dt, cfg.r, W - cfg.r);
    h.y += dy * cfg.speed * dt;
    if (h.y < 0) h.y += H;
    if (h.y >= H) h.y -= H;

    // Nibbling the hedge.
    const cell = findCellCircle(s, h.x, h.y, cfg.r);
    if (cell) {
      if (h.biteCooldown <= 0) {
        removeCell(s, cell.row, cell.col);
        addScore(s, CONFIG.scoring.bite, cell.x + 10, cell.y + 10);
        emit(s, 'bite', { x: cell.x + 10, y: cell.y + 10 });
        addCharge(s, 1);
        h.x = Math.max(cfg.r, Math.min(px, h.x) - cfg.biteBounce);
        h.y = py;
        h.biteCooldown = cfg.biteCooldown;
      } else {
        h.x = px;
        h.y = py;
      }
    }

    // Brushing the Rotcap.
    if (s.rotcap.alive && s.whirl.state !== 'flying') {
      const p = rotcapPos(s);
      const rr = CONFIG.rotcap.r + cfg.r;
      if (dist2(h.x, h.y, p.x, p.y) < rr * rr) {
        if (s.whirl.state === 'winding') {
          killHero(s, 'whirl');
          return;
        }
        addCharge(s, CONFIG.lance.charge);
        emit(s, 'nudge', { x: p.x, y: p.y });
        h.x = Math.max(cfg.r, h.x - cfg.biteBounce * 1.4);
      }
    }

    if (s.lance.state === 'ready') s.lance.y = h.y;
  }

  function fire(s) {
    const h = s.hero;
    if (heroInDew(s)) {
      emit(s, 'blocked');
      return;
    }
    if (s.lance.state === 'ready') {
      s.lance.state = 'flying';
      s.lance.x = CONFIG.lance.x;
      s.lance.y = h.y;
      s.lance.vx = s.params.lanceSpeed;
      emit(s, 'lanceFire', { x: s.lance.x, y: s.lance.y });
      return;
    }
    if (s.dart) return;
    s.dart = {
      x: h.x + h.fx * CONFIG.hero.r,
      y: h.y + h.fy * CONFIG.hero.r,
      vx: h.fx * CONFIG.dart.speed,
      vy: h.fy * CONFIG.dart.speed,
    };
    emit(s, 'dart');
  }

  function updateDart(s, dt) {
    const d = s.dart;
    if (!d) return;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    if (d.x < -10 || d.x > W + 10 || d.y < -10 || d.y > H + 10) {
      s.dart = null;
      return;
    }
    const cell = findCellCircle(s, d.x, d.y, CONFIG.dart.r);
    if (cell) {
      removeCell(s, cell.row, cell.col);
      addScore(s, CONFIG.scoring.shoot, cell.x + 10, cell.y + 10);
      emit(s, 'cellShot', { x: cell.x + 10, y: cell.y + 10 });
      s.dart = null;
      return;
    }
    const e = enemyPos(s);
    if (e) {
      const rr = e.r + CONFIG.dart.r;
      if (dist2(d.x, d.y, e.x, e.y) < rr * rr) {
        emit(s, 'ping', { x: d.x, y: d.y });
        s.dart = null;
      }
    }
  }

  function updateLance(s, dt) {
    const l = s.lance;
    if (l.state !== 'flying') return;
    l.x += l.vx * dt;
    const { w, h } = CONFIG.lance;
    const top = l.y - h / 2;

    // The Sunlance burns Kestra too, so the player must dodge it.
    const hero = s.hero;
    if (circleRect(hero.x, hero.y, CONFIG.hero.r, l.x, top, w, h)) {
      clearLance(s);
      killHero(s, 'lance');
      return;
    }

    const e = enemyPos(s);
    if (e && circleRect(e.x, e.y, e.r, l.x, top, w, h)) {
      let points = CONFIG.scoring.rotcapRest;
      if (s.whirl.state === 'winding') points = CONFIG.scoring.rotcapWinding;
      if (s.whirl.state === 'flying') points = CONFIG.scoring.whirlFlying;
      const kind = s.whirl.state === 'flying' ? 'whirl' : 'rotcap';
      clearLance(s);
      killEnemy(s, points, e, kind);
      return;
    }

    const cell = findCellRect(s, l.x, top, w, h);
    if (cell) {
      removeCell(s, cell.row, cell.col);
      addScore(s, CONFIG.scoring.shoot, cell.x + 10, cell.y + 10);
      emit(s, 'lanceBlocked', { x: cell.x + 10, y: cell.y + 10 });
      clearLance(s);
      return;
    }

    if (l.x > W + 20) clearLance(s);
  }

  function clearLance(s) {
    s.lance.state = 'idle';
    s.lance.vx = 0;
    s.charge = 0;
  }

  function updateSpore(s, dt) {
    const sp = s.spore;
    const h = s.hero;
    const dx = h.x - sp.x;
    const dy = h.y - sp.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.001) {
      const move = Math.min(d, s.params.sporeSpeed * dt);
      sp.x += (dx / d) * move;
      sp.y += (dy / d) * move;
    }
    const rr = CONFIG.spore.r + CONFIG.hero.r;
    if (!heroInDew(s) && h.invuln <= 0 && dist2(sp.x, sp.y, h.x, h.y) < rr * rr) {
      killHero(s, 'spore');
    }
  }

  function updateWhirl(s, dt) {
    const w = s.whirl;
    if (!s.rotcap.alive) return;
    if (w.state === 'home') {
      w.timer -= dt;
      if (w.timer <= 0) {
        w.state = 'winding';
        w.timer = CONFIG.whirl.wind;
        emit(s, 'whirlWarn');
      }
      return;
    }
    w.spin += dt * (w.state === 'winding' ? 14 : 22);
    if (w.state === 'winding') {
      w.timer -= dt;
      if (w.timer <= 0) {
        const p = rotcapPos(s);
        w.x = p.x;
        w.y = p.y;
        const dx = s.hero.x - p.x;
        const dy = s.hero.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        w.vx = (dx / d) * s.params.whirlSpeed;
        w.vy = (dy / d) * s.params.whirlSpeed;
        w.state = 'flying';
        emit(s, 'whirlLaunch', { x: p.x, y: p.y });
      }
      return;
    }
    // flying
    if (s.params.whirlTurn > 0) {
      const want = Math.atan2(s.hero.y - w.y, s.hero.x - w.x);
      const have = Math.atan2(w.vy, w.vx);
      let diff = want - have;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const turn = clamp(diff, -s.params.whirlTurn * dt, s.params.whirlTurn * dt);
      const sp = Math.hypot(w.vx, w.vy);
      const a = have + turn;
      w.vx = Math.cos(a) * sp;
      w.vy = Math.sin(a) * sp;
    }
    w.x += w.vx * dt;
    w.y += w.vy * dt;
    const rr = CONFIG.whirl.r + CONFIG.hero.r;
    if (s.hero.invuln <= 0 && dist2(w.x, w.y, s.hero.x, s.hero.y) < rr * rr) {
      killHero(s, 'whirl');
      return;
    }
    const m = 40;
    if (w.x < -m || w.x > W + m || w.y < -m || w.y > H + m) {
      w.state = 'home';
      w.timer = whirlDelay(s);
      w.spin = 0;
      emit(s, 'whirlHome');
    }
  }

  function killHero(s, cause) {
    if (s.phase !== 'play') return;
    s.phase = 'dying';
    s.timer = CONFIG.timers.death;
    s.lives = Math.max(0, s.lives - 1);
    s.dart = null;
    emit(s, 'death', { x: s.hero.x, y: s.hero.y, cause });
  }

  function afterDeath(s) {
    if (s.lives <= 0) {
      s.phase = 'gameover';
      emit(s, 'gameOver');
      return;
    }
    s.phase = 'play';
    resetRound(s);
  }

  function killEnemy(s, points, at, kind) {
    s.rotcap.alive = false;
    s.whirl.state = 'home';
    s.dart = null;
    const bonus = CONFIG.scoring.clearPerLevel * s.level;
    s.lastKill = { points, bonus, kind, x: at.x, y: at.y };
    addScore(s, points, at.x, at.y);
    addScore(s, bonus);
    s.phase = 'clear';
    s.timer = CONFIG.timers.clear;
    emit(s, 'enemyDown', { x: at.x, y: at.y, points, bonus, kind });
  }

  function nextLevel(s) {
    s.level++;
    s.phase = 'play';
    setupLevel(s);
    emit(s, 'levelStart', { level: s.level });
  }

  function drainEvents(s) {
    const e = s.events;
    s.events = [];
    return e;
  }

  return {
    CONFIG,
    PATTERNS,
    createGame,
    step,
    levelParams,
    buildCells,
    countCells,
    forEachCell,
    rotcapPos,
    enemyPos,
    inDew,
    heroInDew,
    drainEvents,
    mulberry32,
    // exposed for tests
    _internal: { killHero, addScore, addCharge, circleRect, rectRect, findCellCircle },
  };
});
