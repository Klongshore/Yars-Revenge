'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSingle } = require('../tools/build-single.js');

test('given_the_project_when_built_as_one_file_then_it_has_no_outside_scripts_or_styles', () => {
  const html = buildSingle();
  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.ok(!/<script src=/.test(html));
  assert.ok(!/<link rel="stylesheet"/.test(html));
  assert.ok(html.includes('BRAMBLEWING'));
  assert.equal((html.match(/<script>/g) || []).length, 6);
});
