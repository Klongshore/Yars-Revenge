'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../js/game.js');

const C = G.CONFIG;
const DT = 1 / 120;

// A game whose hedge stands still, so positions are easy to reason about.
function stillGame(opts) {
  const s = G.createGame(Object.assign({ seed: 42 }, opts));
  s.params.swaySpeed = 0;
  s.params.weaveStep = 1e9;
  s.fort.weaveTimer = 1e9;
  s.whirl.timer = 1e9;
  s.hero.invuln = 0;
  // keep the spore far away unless a test wants it
  s.params.sporeSpeed = 0;
  s.spore.x = 790;
  s.spore.y = 550;
  return s;
}

function run(s, input, seconds) {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) G.step(s, input, DT);
}

function firstCellInRow(s, wantRow) {
  let found = null;
  G.forEachCell(s, (row, col, x, y) => {
    if (row === wantRow && (!found || x < found.x)) found = { row, col, x, y };
    return false;
  });
  return found;
}

function types(s) {
  return G.drainEvents(s).map((e) => e.type);
}

test('given_a_new_game_when_created_then_it_starts_on_level_one_with_three_lives', () => {
  const s = G.createGame({ seed: 1 });
  assert.equal(s.level, 1);
  assert.equal(s.lives, 3);
  assert.equal(s.score, 0);
  assert.equal(s.phase, 'play');
  assert.equal(s.params.pattern, 'crescent');
  assert.equal(s.lance.state, 'idle');
});

test('given_each_pattern_when_hedge_is_built_then_it_has_cells_and_a_hollow_for_the_rotcap', () => {
  for (const p of G.PATTERNS) {
    const cells = G.buildCells(p);
    assert.equal(cells.length, C.fort.rows);
    assert.equal(cells[0].length, C.fort.cols);
    const n = cells.flat().filter(Boolean).length;
    assert.ok(n > 40, p + ' has ' + n + ' cells');
    // the cell under the Rotcap is empty
    assert.equal(cells[8][4], false);
    assert.equal(cells[9][4], false);
  }
});

test('given_the_knot_pattern_when_built_then_it_has_fewer_cells_than_the_crescent', () => {
  const a = G.buildCells('crescent').flat().filter(Boolean).length;
  const b = G.buildCells('knot').flat().filter(Boolean).length;
  assert.ok(b < a);
});

test('given_kestra_at_the_top_when_flying_up_then_she_wraps_to_the_bottom', () => {
  const s = stillGame();
  s.hero.x = 150;
  s.hero.y = 2;
  run(s, { dy: -1 }, 0.1);
  assert.ok(s.hero.y > C.height - 30, 'y was ' + s.hero.y);
});

test('given_kestra_at_the_left_edge_when_flying_left_then_she_stays_on_screen', () => {
  const s = stillGame();
  s.hero.x = 20;
  run(s, { dx: -1 }, 0.5);
  assert.equal(s.hero.x, C.hero.r);
});

test('given_kestra_touching_a_thorn_when_she_flies_into_it_then_she_bites_it_scores_and_bounces_back', () => {
  const s = stillGame();
  const cell = firstCellInRow(s, 9);
  s.hero.y = cell.y + 10;
  s.hero.x = cell.x - C.hero.r - 1;
  const before = G.countCells(s);
  run(s, { dx: 1 }, 0.05);
  assert.equal(G.countCells(s), before - 1);
  assert.equal(s.score, C.scoring.bite);
  assert.equal(s.charge, 1);
  assert.ok(s.hero.x < cell.x - C.hero.r - 10, 'bounced back to ' + s.hero.x);
  assert.ok(types(s).includes('bite'));
});

test('given_kestra_pressed_against_the_hedge_when_bite_cooldown_runs_then_she_cannot_pass_through', () => {
  const s = stillGame();
  const cell = firstCellInRow(s, 9);
  s.hero.y = cell.y + 10;
  s.hero.x = cell.x - C.hero.r - 1;
  run(s, { dx: 1 }, 0.3);
  // she keeps nibbling, but is never deeper than the hedge's left edge plus a cell
  assert.ok(s.hero.x < cell.x + 40);
});

test('given_five_bites_when_the_fifth_lands_then_the_sunlance_is_ready', () => {
  const s = stillGame();
  const cell = firstCellInRow(s, 9);
  s.hero.y = cell.y + 10;
  s.hero.x = cell.x - C.hero.r - 1;
  for (let i = 0; i < 400 && s.lance.state === 'idle'; i++) G.step(s, { dx: 1 }, DT);
  assert.equal(s.lance.state, 'ready');
  assert.equal(s.charge, C.lance.charge);
  assert.ok(types(s).includes('lanceReady'));
});

test('given_kestra_brushing_the_rotcap_when_it_is_resting_then_the_sunlance_is_ready_at_once', () => {
  const s = stillGame();
  const p = G.rotcapPos(s);
  // clear the hedge so she can reach it
  s.fort.cells = s.fort.cells.map((r) => r.map(() => false));
  s.hero.x = p.x - C.rotcap.r - C.hero.r - 2;
  s.hero.y = p.y;
  run(s, { dx: 1 }, 0.05);
  assert.equal(s.lance.state, 'ready');
  assert.ok(s.hero.x < p.x - C.rotcap.r - C.hero.r - 10);
});

test('given_a_ready_sunlance_when_kestra_moves_then_it_follows_her_height', () => {
  const s = stillGame();
  s.lance.state = 'ready';
  s.hero.x = 150;
  s.hero.y = 200;
  run(s, { dy: 1 }, 0.2);
  assert.equal(s.lance.y, s.hero.y);
  assert.equal(s.lance.x, C.lance.x);
});

test('given_a_ready_sunlance_when_fire_is_pressed_then_it_flies_right', () => {
  const s = stillGame();
  s.lance.state = 'ready';
  s.hero.x = 150;
  s.hero.y = 80;
  G.step(s, { fire: true }, DT);
  assert.equal(s.lance.state, 'flying');
  s.hero.y = 400; // dodge
  const x0 = s.lance.x;
  run(s, {}, 0.1);
  assert.ok(s.lance.x > x0 + 30);
  assert.equal(s.dart, null);
});

test('given_a_flying_sunlance_when_kestra_stays_in_its_path_then_she_is_burned', () => {
  const s = stillGame();
  s.lance.state = 'ready';
  s.hero.x = 150;
  s.hero.y = 80;
  G.step(s, { fire: true }, DT);
  run(s, {}, 0.5);
  assert.equal(s.phase, 'dying');
  assert.equal(s.lives, 2);
  const ev = G.drainEvents(s).find((e) => e.type === 'death');
  assert.equal(ev.cause, 'lance');
});

test('given_a_flying_sunlance_when_it_reaches_a_resting_rotcap_then_the_level_is_cleared', () => {
  const s = stillGame();
  s.fort.cells = s.fort.cells.map((r) => r.map(() => false));
  const p = G.rotcapPos(s);
  s.lance.state = 'flying';
  s.lance.x = 200;
  s.lance.y = p.y;
  s.lance.vx = 430;
  s.hero.x = 100;
  s.hero.y = p.y + 150;
  run(s, {}, 1.5);
  assert.equal(s.phase, 'clear');
  assert.equal(s.rotcap.alive, false);
  assert.equal(s.score, C.scoring.rotcapRest + C.scoring.clearPerLevel);
  assert.equal(s.lastKill.kind, 'rotcap');
});

test('given_a_flying_sunlance_when_a_thorn_is_in_the_way_then_the_thorn_takes_the_hit', () => {
  const s = stillGame();
  const p = G.rotcapPos(s);
  const before = G.countCells(s);
  s.lance.state = 'flying';
  s.lance.x = 200;
  s.lance.y = p.y;
  s.lance.vx = 430;
  s.hero.x = 100;
  s.hero.y = p.y + 150;
  run(s, {}, 1.5);
  assert.equal(s.phase, 'play');
  assert.equal(s.rotcap.alive, true);
  assert.equal(G.countCells(s), before - 1);
  assert.equal(s.lance.state, 'idle');
  assert.equal(s.charge, 0);
});

test('given_a_sunlance_that_misses_when_it_leaves_the_screen_then_the_charge_resets', () => {
  const s = stillGame();
  s.lance.state = 'flying';
  s.lance.x = 200;
  s.lance.y = 20; // above the hedge
  s.lance.vx = 430;
  s.charge = 5;
  s.hero.y = 400;
  run(s, {}, 2);
  assert.equal(s.lance.state, 'idle');
  assert.equal(s.charge, 0);
});

test('given_no_sunlance_when_fire_is_pressed_then_a_dart_flies_the_way_kestra_faces', () => {
  const s = stillGame();
  s.hero.x = 150;
  s.hero.y = 30;
  G.step(s, { dy: -1 }, DT);
  G.step(s, { fire: true }, DT);
  assert.ok(s.dart);
  assert.ok(s.dart.vy < 0);
  assert.ok(types(s).includes('dart'));
});

test('given_a_dart_in_flight_when_fire_is_pressed_again_then_no_second_dart_appears', () => {
  const s = stillGame();
  s.hero.x = 150;
  G.step(s, { fire: true }, DT);
  const d = s.dart;
  G.step(s, { fire: true }, DT);
  assert.equal(s.dart, d);
});

test('given_a_dart_when_it_hits_a_thorn_then_the_thorn_is_destroyed_for_points', () => {
  const s = stillGame();
  const cell = firstCellInRow(s, 4);
  s.hero.x = 200;
  s.hero.y = cell.y + 10;
  const before = G.countCells(s);
  G.step(s, { fire: true }, DT);
  run(s, {}, 1.2);
  assert.equal(G.countCells(s), before - 1);
  assert.equal(s.score, C.scoring.shoot);
  assert.equal(s.dart, null);
});

test('given_kestra_in_the_dew_band_when_fire_is_pressed_then_nothing_is_fired', () => {
  const s = stillGame();
  s.hero.x = C.dew.x + C.dew.w / 2;
  s.lance.state = 'ready';
  G.step(s, { fire: true }, DT);
  assert.equal(s.dart, null);
  assert.equal(s.lance.state, 'ready');
  assert.ok(types(s).includes('blocked'));
});

test('given_the_spore_when_time_passes_then_it_drifts_toward_kestra', () => {
  const s = stillGame();
  s.params.sporeSpeed = 60;
  s.hero.x = 100;
  s.hero.y = 280;
  s.spore.x = 500;
  s.spore.y = 280;
  run(s, {}, 1);
  assert.ok(Math.abs(s.spore.x - 440) < 1, 'spore at ' + s.spore.x);
});

test('given_the_spore_touches_kestra_when_she_is_outside_the_dew_then_she_loses_a_life', () => {
  const s = stillGame();
  s.hero.x = 150;
  s.hero.y = 280;
  s.spore.x = 155;
  s.spore.y = 280;
  G.step(s, {}, DT);
  assert.equal(s.phase, 'dying');
  assert.equal(s.lives, 2);
});

test('given_the_spore_touches_kestra_when_she_is_in_the_dew_then_she_is_safe', () => {
  const s = stillGame();
  s.hero.x = C.dew.x + 40;
  s.hero.y = 280;
  s.spore.x = s.hero.x + 3;
  s.spore.y = 280;
  s.params.sporeSpeed = 60;
  run(s, {}, 1);
  assert.equal(s.phase, 'play');
  assert.equal(s.lives, 3);
});

test('given_kestra_just_respawned_when_the_spore_touches_her_then_she_is_safe_for_a_moment', () => {
  const s = stillGame();
  s.hero.invuln = 1;
  s.spore.x = s.hero.x;
  s.spore.y = s.hero.y;
  G.step(s, {}, DT);
  assert.equal(s.phase, 'play');
});

test('given_the_whirl_timer_runs_out_when_it_winds_up_then_the_rotcap_launches_at_kestra', () => {
  const s = stillGame();
  s.hero.x = 100;
  s.hero.y = 280;
  s.whirl.timer = 0.001;
  G.step(s, {}, DT);
  assert.equal(s.whirl.state, 'winding');
  assert.ok(types(s).includes('whirlWarn'));
  run(s, {}, C.whirl.wind + 0.05);
  assert.equal(s.whirl.state, 'flying');
  assert.ok(s.whirl.vx < 0, 'flies left toward Kestra');
});

test('given_a_flying_whirlcap_when_it_leaves_the_screen_then_it_returns_home', () => {
  const s = stillGame();
  s.hero.x = 100;
  s.hero.y = 60;
  s.whirl.state = 'flying';
  s.whirl.x = 400;
  s.whirl.y = 280;
  s.whirl.vx = 0;
  s.whirl.vy = 400;
  run(s, {}, 1);
  assert.equal(s.whirl.state, 'home');
  assert.ok(s.whirl.timer > 0);
});

test('given_a_flying_whirlcap_when_it_hits_kestra_in_the_dew_then_she_still_loses_a_life', () => {
  const s = stillGame();
  s.hero.x = C.dew.x + 40;
  s.hero.y = 280;
  s.whirl.state = 'flying';
  s.whirl.x = s.hero.x + 60;
  s.whirl.y = 280;
  s.whirl.vx = -300;
  s.whirl.vy = 0;
  run(s, {}, 0.5);
  assert.equal(s.phase, 'dying');
});

test('given_a_flying_whirlcap_when_the_sunlance_catches_it_then_it_scores_the_big_bonus', () => {
  const s = stillGame();
  s.hero.x = 100;
  s.hero.y = 500;
  s.whirl.state = 'flying';
  s.whirl.x = 300;
  s.whirl.y = 150;
  s.whirl.vx = 0;
  s.whirl.vy = 0;
  s.lance.state = 'flying';
  s.lance.x = 200;
  s.lance.y = 150;
  s.lance.vx = 430;
  run(s, {}, 0.5);
  assert.equal(s.phase, 'clear');
  assert.equal(s.lastKill.kind, 'whirl');
  assert.equal(s.score, C.scoring.whirlFlying + C.scoring.clearPerLevel);
});

test('given_a_winding_rotcap_when_kestra_touches_it_then_she_loses_a_life', () => {
  const s = stillGame();
  s.fort.cells = s.fort.cells.map((r) => r.map(() => false));
  const p = G.rotcapPos(s);
  s.whirl.state = 'winding';
  s.whirl.timer = 5;
  s.hero.x = p.x - C.rotcap.r - C.hero.r - 2;
  s.hero.y = p.y;
  run(s, { dx: 1 }, 0.05);
  assert.equal(s.phase, 'dying');
});

test('given_a_cleared_level_when_the_pause_ends_then_the_next_level_starts_with_a_new_pattern', () => {
  const s = G.createGame({ seed: 7 });
  s.rotcap.alive = false;
  s.phase = 'clear';
  s.timer = 0.05;
  run(s, {}, 0.1);
  assert.equal(s.level, 2);
  assert.equal(s.phase, 'play');
  assert.equal(s.params.pattern, 'weave');
  assert.equal(s.rotcap.alive, true);
  assert.equal(s.lance.state, 'idle');
});

test('given_higher_levels_when_settings_are_read_then_things_get_faster_and_patterns_cycle', () => {
  const a = G.levelParams(1);
  const b = G.levelParams(6);
  assert.ok(b.sporeSpeed > a.sporeSpeed);
  assert.ok(b.whirlSpeed > a.whirlSpeed);
  assert.ok(b.whirlInterval < a.whirlInterval);
  assert.equal(a.whirlTurn, 0);
  assert.ok(b.whirlTurn > 0);
  assert.deepEqual([1, 2, 3, 4].map((l) => G.levelParams(l).pattern), ['crescent', 'weave', 'knot', 'crescent']);
  const far = G.levelParams(99);
  assert.ok(far.sporeSpeed <= 150 && far.whirlInterval >= 3.5 && far.weaveStep >= 0.1);
});

test('given_the_weave_pattern_when_time_passes_then_rows_slide_in_opposite_directions', () => {
  const s = G.createGame({ seed: 3, level: 2 });
  s.whirl.timer = 1e9;
  s.params.sporeSpeed = 0;
  s.spore.x = 790;
  run(s, {}, s.params.weaveStep + 0.01);
  assert.equal(s.fort.off[0], 1);
  assert.equal(s.fort.off[1], C.fort.cols - 1);
});

test('given_the_hedge_when_time_passes_then_it_sways_up_and_down', () => {
  const s = G.createGame({ seed: 3 });
  s.whirl.timer = 1e9;
  const top0 = s.fort.top;
  run(s, {}, 1);
  assert.notEqual(s.fort.top, top0);
});

test('given_a_score_crossing_ten_thousand_when_points_are_added_then_an_extra_life_is_given', () => {
  const s = G.createGame({ seed: 1 });
  G._internal.addScore(s, 9990);
  assert.equal(s.lives, 3);
  G._internal.addScore(s, 20);
  assert.equal(s.lives, 4);
  assert.equal(s.nextLifeAt, 30000);
  G._internal.addScore(s, 20000);
  assert.equal(s.lives, 5);
  assert.ok(G.drainEvents(s).filter((e) => e.type === 'extraLife').length === 2);
});

test('given_many_extra_lives_when_more_are_earned_then_lives_stop_at_the_cap', () => {
  const s = G.createGame({ seed: 1 });
  G._internal.addScore(s, 1000000);
  assert.equal(s.lives, C.lives.max);
});

test('given_the_last_life_lost_when_the_death_pause_ends_then_the_game_is_over', () => {
  const s = stillGame();
  s.lives = 1;
  G._internal.killHero(s, 'spore');
  assert.equal(s.lives, 0);
  run(s, {}, C.timers.death + 0.1);
  assert.equal(s.phase, 'gameover');
  assert.ok(types(s).includes('gameOver'));
});

test('given_a_life_lost_when_the_death_pause_ends_then_kestra_respawns_safely', () => {
  const s = stillGame();
  s.hero.x = 500;
  s.lance.state = 'ready';
  G._internal.killHero(s, 'spore');
  run(s, {}, C.timers.death + 0.05);
  assert.equal(s.phase, 'play');
  assert.equal(s.lives, 2);
  assert.equal(s.hero.x, C.hero.startX);
  assert.ok(s.hero.invuln > 0);
  assert.equal(s.lance.state, 'idle');
});

test('given_the_same_seed_and_inputs_when_played_then_the_games_match', () => {
  function play(seed) {
    const s = G.createGame({ seed });
    const rng = G.mulberry32(99);
    for (let i = 0; i < 3000; i++) {
      G.step(s, { dx: rng() * 2 - 1, dy: rng() * 2 - 1, fire: rng() < 0.05 }, DT);
    }
    return [s.score, s.lives, s.level, s.hero.x.toFixed(3), s.hero.y.toFixed(3), G.countCells(s)];
  }
  assert.deepEqual(play(5), play(5));
});

test('given_random_play_for_a_long_time_when_stepping_then_nothing_breaks', () => {
  const rng = G.mulberry32(1234);
  for (let g = 0; g < 6; g++) {
    const s = G.createGame({ seed: g + 10 });
    for (let i = 0; i < 20000; i++) {
      G.step(s, { dx: rng() * 2 - 1, dy: rng() * 2 - 1, fire: rng() < 0.08 }, DT);
      G.drainEvents(s);
      if (s.phase === 'gameover') break;
    }
    for (const v of [s.hero.x, s.hero.y, s.spore.x, s.spore.y, s.fort.top, s.score]) {
      assert.ok(Number.isFinite(v));
    }
    assert.ok(s.hero.x >= C.hero.r && s.hero.x <= C.width - C.hero.r);
    assert.ok(s.hero.y >= 0 && s.hero.y < C.height);
  }
});

test('given_a_game_over_when_stepping_then_nothing_changes', () => {
  const s = stillGame();
  s.phase = 'gameover';
  const x = s.hero.x;
  run(s, { dx: 1, fire: true }, 0.5);
  assert.equal(s.hero.x, x);
  assert.equal(s.dart, null);
});

test('given_a_simple_strategy_when_playing_level_one_then_the_rotcap_can_be_brought_down', () => {
  // A crude bot: tunnel toward the Rotcap, call the Sunlance, line up, fire, dodge up.
  // If this ever fails, level one has probably become too hard.
  let kills = 0;
  for (let seed = 1; seed <= 5; seed++) {
    const s = G.createGame({ seed });
    let dodge = 0;
    for (let i = 0; i < 120 * 120 && s.phase !== 'gameover' && s.level === 1; i++) {
      const h = s.hero;
      const p = G.rotcapPos(s);
      let dx = 0;
      let dy = 0;
      let fire = false;
      if (dodge > 0) {
        dodge -= DT;
        dy = -1;
      } else if (s.lance.state === 'ready') {
        dy = Math.max(-1, Math.min(1, (p.y - h.y) / 10));
        dx = h.x < 140 ? 1 : h.x > 200 ? -1 : 0;
        if (Math.abs(p.y - h.y) < 4 && h.x > 120 && !G.inDew(h.x)) {
          fire = true;
          dodge = 0.35;
        }
      } else if (s.lance.state === 'flying') {
        dy = -1;
      } else {
        dy = Math.max(-1, Math.min(1, (p.y - h.y) / 10));
        dx = 1;
        fire = i % 10 === 0;
        const sp = s.spore;
        if (Math.hypot(sp.x - h.x, sp.y - h.y) < 60 && !G.inDew(h.x)) dy = sp.y > h.y ? -1 : 1;
      }
      G.step(s, { dx, dy, fire }, DT);
      for (const e of G.drainEvents(s)) if (e.type === 'enemyDown') kills++;
    }
  }
  assert.ok(kills >= 3, 'bot brought the Rotcap down ' + kills + ' times in 5 games');
});
