'use strict';
const test = require('node:test');
const assert = require('node:assert');
const shot = require('../src/shot');

test('whole page: all of it, or the top when too tall', () => {
  assert.deepStrictEqual(shot.fullClip({ width: 1280, height: 5000 }, 1), { x: 0, y: 0, width: 1280, height: 5000, scale: 1, cut: false });
  const big = shot.fullClip({ width: 1280, height: 40000 }, 2);
  assert.strictEqual(big.height, 8000);
  assert.strictEqual(big.cut, true);
  assert.strictEqual(shot.fullClip({ width: 1280.4, height: 900.2 }, 1.25).width, 1281);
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
