'use strict';
const test = require('node:test');
const assert = require('node:assert');
const shot = require('../src/shot');

test('whole page: in tiles that add up, and only cut when really too tall', () => {
  const a = shot.fullPlan({ width: 1280, height: 9001 }, 1);
  assert.strictEqual(a.tiles.reduce((n, t) => n + t.height, 0), 9001);
  assert.deepStrictEqual(a.tiles.map((t) => t.y), [0, 4000, 8000]);
  assert.strictEqual(a.cut, false);
  // 150% Windows scaling: full sharpness when it fits, normal sharpness when it doesn't
  assert.strictEqual(shot.fullPlan({ width: 842, height: 10820 }, 1.5).scale, 1);
  const tall = shot.fullPlan({ width: 842, height: 28000 }, 1.5);
  assert.ok(Math.abs(tall.scale * 1.5 - 1) < 1e-9);
  assert.strictEqual(tall.cut, false);
  assert.strictEqual(shot.fullPlan({ width: 842, height: 40000 }, 1.5).cut, true);
});

test('file names are safe and readable', () => {
  const d = new Date(2026, 11, 21, 21, 5, 9);
  assert.strictEqual(shot.fileName('Republic Bank | Online Banking', d), 'Yard screenshot 2026-12-21 at 21.05.09 - Republic Bank Online Banking.png');
  assert.strictEqual(shot.fileName('', d), 'Yard screenshot 2026-12-21 at 21.05.09.png');
  assert.strictEqual(shot.fileName('Barber’s "best" cuts / prices?', d), 'Yard screenshot 2026-12-21 at 21.05.09 - Barber s best cuts prices.png');
});

test('typed screenshot requests', () => {
  assert.strictEqual(shot.typedMode('screenshot'), 'visible');
  assert.strictEqual(shot.typedMode('take a screenshot'), 'visible');
  assert.strictEqual(shot.typedMode('screen shot whole page'), 'full');
  assert.strictEqual(shot.typedMode('screenshot part of the page'), 'area');
  assert.strictEqual(shot.typedMode('snip'), 'area');
  assert.strictEqual(shot.typedMode('screenshots of iphone 17'), null);
  assert.strictEqual(shot.typedMode('capture the flag'), null);
});
