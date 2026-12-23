'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { decide, nextPatch, withNews } = require('../tools/engine-update');

test('takes the newest engine of the same line only', () => {
  const all = ['44.13.3', '45.7.0', '45.8.2', '45.10.0', '45.9.9', '46.0.0-beta.7'];
  assert.deepStrictEqual(decide('45.8.2', all), { update: '45.10.0', nextLine: '' });
  assert.deepStrictEqual(decide('45.10.0', all), { update: '', nextLine: '' });
  assert.deepStrictEqual(decide('45.10.0', [...all, '46.0.1']), { update: '', nextLine: '46.0.1' });
});

test('makes the next Yard version and its news', () => {
  assert.strictEqual(nextPatch('0.30.9'), '0.30.10');
  const f = withNews({ version: '0.30.0', whatsNew: [{ version: '0.30.0' }] }, '0.30.1', '2027-01-04');
  assert.strictEqual(f.whatsNew[0].version, '0.30.1');
  assert.strictEqual(f.whatsNew.length, 2);
});
