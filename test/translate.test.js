'use strict';
const test = require('node:test');
const assert = require('node:assert');
const tr = require('../src/translate');

test('batches keep order and limits', () => {
  const items = Array.from({ length: 130 }, (_, i) => `item ${i}`);
  const b = tr.batches(items, 60, 100000);
  assert.deepStrictEqual(b.map((x) => [x.start, x.items.length]), [[0, 60], [60, 60], [120, 10]]);
  const c = tr.batches(['a'.repeat(3000), 'b'.repeat(3000), 'c'], 60, 5000);
  assert.deepStrictEqual(c.map((x) => x.start), [0, 1]);
});

test('reply parsing needs the same number of items', () => {
  assert.deepStrictEqual(tr.parseReply('Sure:\n["Hello","World"]', 2), ['Hello', 'World']);
  assert.strictEqual(tr.parseReply('["Hello"]', 2), null);
  assert.strictEqual(tr.parseReply('no json', 1), null);
});

test('language names', () => {
  assert.strictEqual(tr.languageName('es'), 'Spanish');
  assert.strictEqual(tr.languageName('fr'), 'French');
  assert.strictEqual(tr.languageName(''), '');
});
