'use strict';

const test = require('node:test');
const assert = require('node:assert');
const sg = require('../src/suggest');

const now = Date.now();
const history = [
  { url: 'https://www.facebook.com/', title: 'Facebook', time: now - 1000 },
  { url: 'https://www.facebook.com/', title: 'Facebook', time: now - 5000 },
  { url: 'https://www.facebook.com/haircutsbystetson', title: 'Haircuts by Stetson | Facebook', time: now - 9000 },
  { url: 'https://aismartbooking.com/staff/dashboard', title: 'Staff Dashboard', time: now - 2000 },
];
const bookmarks = [{ url: 'https://republictt.com/', title: 'Republic Bank' }];

test('ranks history and bookmarks and completes inline', () => {
  const r = sg.build('fac', history, bookmarks, 'Brave Search');
  assert.strictEqual(r.items[0].type, 'search');
  assert.strictEqual(r.items[1].url, 'https://www.facebook.com/');
  assert.strictEqual(r.inline, 'facebook.com');
  assert.strictEqual(sg.build('republic', history, bookmarks).items[1].type, 'bookmark');
  assert.strictEqual(sg.build('stetson haircuts', history, bookmarks).items[1].url, 'https://www.facebook.com/haircutsbystetson');
  assert.strictEqual(sg.build('aismartbooking.com', history, bookmarks).items[0].type, 'url');
  assert.strictEqual(sg.build('how to fade', history, bookmarks).inline, '');
});

test('reads search-engine suggestions', () => {
  const r = sg.parseRemote('skin', ['skin', ['skin', 'skin fade', 'skin care', 'skin fade']]);
  assert.deepStrictEqual(r.map((x) => x.value), ['skin fade', 'skin care']);
  assert.deepStrictEqual(sg.parseRemote('x', { nope: 1 }), []);
});
