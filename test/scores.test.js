'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../js/scores.js');

function memStorage(initial) {
  const m = new Map(Object.entries(initial || {}));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m };
}

test('given_empty_storage_when_scores_load_then_the_list_is_empty', () => {
  assert.deepEqual(S.load(memStorage()), []);
});

test('given_broken_storage_data_when_scores_load_then_the_list_is_empty', () => {
  assert.deepEqual(S.load(memStorage({ [S.KEY]: '{not json' })), []);
  assert.deepEqual(S.load(memStorage({ [S.KEY]: '{"a":1}' })), []);
  assert.deepEqual(S.load(null), []);
});

test('given_storage_that_throws_when_saving_then_it_reports_failure_without_crashing', () => {
  const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  assert.equal(S.save(bad, [{ score: 1 }]), false);
  assert.deepEqual(S.load(bad), []);
});

test('given_seven_scores_when_saved_and_loaded_then_only_the_top_five_remain_in_order', () => {
  const st = memStorage();
  const list = [5, 90, 20, 70, 1, 60, 30].map((score) => ({ name: 'abc', score, level: 2, date: '2026-12-17' }));
  S.save(st, list);
  const back = S.load(st);
  assert.deepEqual(back.map((e) => e.score), [90, 70, 60, 30, 20]);
  assert.equal(back[0].name, 'ABC');
});

test('given_a_full_table_when_a_score_is_too_low_then_it_does_not_qualify', () => {
  const list = [500, 400, 300, 200, 100].map((score) => ({ score }));
  assert.equal(S.qualifies(list, 100), false);
  assert.equal(S.qualifies(list, 101), true);
  assert.equal(S.qualifies([], 0), false);
  assert.equal(S.qualifies([], 10), true);
});

test('given_a_new_score_when_inserted_then_its_rank_is_returned', () => {
  const list = [500, 300, 100].map((score) => ({ name: 'AAA', score, level: 1 }));
  const r = S.insert(list, { name: 'kes', score: 400, level: 3, date: '2026-12-17' });
  assert.equal(r.rank, 1);
  assert.deepEqual(r.list.map((e) => e.score), [500, 400, 300, 100]);
  assert.equal(r.list[1].name, 'KES');
  assert.equal(r.list[1]._new, undefined);
});

test('given_odd_initials_when_cleaned_then_only_three_letters_or_digits_remain', () => {
  assert.equal(S.cleanName('k!e s9z'), 'KES');
  assert.equal(S.cleanName(''), '---');
});

test('given_a_date_when_formatted_then_it_reads_yyyy_mm_dd', () => {
  assert.equal(S.today(new Date(2026, 0, 5)), '2026-01-05');
});
