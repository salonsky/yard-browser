'use strict';
const test = require('node:test');
const assert = require('node:assert');
const n = require('../src/neterrors');

test('errors become the right message', () => {
  assert.strictEqual(n.kindFor(-105), 'notfound');
  assert.strictEqual(n.kindFor(-106), 'offline');
  assert.strictEqual(n.kindFor(-102), 'down');
  assert.strictEqual(n.kindFor(-118), 'slow');
  assert.strictEqual(n.kindFor(-999), 'failed');
});

test('no internet or a typo is not "this site is not secure"', () => {
  assert.strictEqual(n.meansNoHttps(-105), false);
  assert.strictEqual(n.meansNoHttps(-106), false);
  assert.strictEqual(n.meansNoHttps(-102), true);
  assert.strictEqual(n.meansNoHttps(-107), true);
});

test('only known apps may be opened by a link', () => {
  assert.strictEqual(n.appFor('mailto:a@b.com').name, 'your email app');
  assert.strictEqual(n.appFor('WhatsApp://send?phone=1').name, 'WhatsApp');
  for (const bad of ['file:///c:/x.exe', 'javascript:alert(1)', 'ms-msdt:/id', 'search-ms:query', 'constructor:1', 'https://x.com', '']) assert.strictEqual(n.appFor(bad), null, bad);
});
