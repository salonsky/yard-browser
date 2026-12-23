'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Store } = require('../src/store');

test('a spoiled file is replaced by the copy from last time', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'yard-')), 'bookmarks.json');
  const a = new Store(f, []);
  a.data = [{ url: 'https://a.tt' }];
  a.flush();
  new Store(f, []); // next start: keeps a copy
  fs.writeFileSync(f, ''); // power cut
  assert.deepStrictEqual(new Store(f, []).data, [{ url: 'https://a.tt' }]);
  fs.writeFileSync(f, '\0\0\0');
  assert.deepStrictEqual(new Store(f, []).data, [{ url: 'https://a.tt' }]);
  assert.deepStrictEqual(new Store(`${f}.none`, { x: 1 }).data, { x: 1 });
});
