'use strict';
const test = require('node:test');
const assert = require('node:assert');
const a = require('../src/actions');

const tabs = [
  { id: 1, title: 'Facebook', url: 'https://www.facebook.com/', active: true },
  { id: 2, title: 'Haircuts by Stetson | Facebook', url: 'https://www.facebook.com/stetson', active: false },
  { id: 3, title: 'YouTube', url: 'https://www.youtube.com/', active: false },
];
const page = { url: 'https://example.com/', title: 'Example' };

test('commands become actions', () => {
  assert.strictEqual(a.match('close all facebook tabs', { tabs })[0].action, 'close-tabs:1,2');
  assert.strictEqual(a.match('close other tabs', { tabs })[0].title, 'Close 2 other tabs');
  assert.strictEqual(a.match('dark mode', {})[0].action, 'theme:dark');
  assert.strictEqual(a.match('make the browser darker', {})[0].action, 'theme:dark');
  assert.strictEqual(a.match('summarise this page', { page })[0].action, 'assistant:summarise');
  assert.deepStrictEqual(a.match('summarise this page', {}), []);
  assert.strictEqual(a.match('history', {})[0].action, 'page:history');
  assert.strictEqual(a.match('/settings', {})[0].action, 'page:settings');
  assert.strictEqual(a.match('find my downloaded pdf', {})[0].action, 'page:downloads');
  assert.strictEqual(a.match('find price on this page', { page })[0].action, 'find:price');
  assert.strictEqual(a.match('compare my tabs', { tabs })[0].action, 'assistant:compare');
  assert.deepStrictEqual(a.match('best barber in arima', { tabs, page }), []);
  assert.deepStrictEqual(a.match('facebook', { tabs, page }), []);
});

test('open tabs and prefixes', () => {
  const m = a.tabMatches('you', tabs);
  assert.deepStrictEqual(m.map((x) => x.id), [3]);
  assert.ok(m[0].strong);
  assert.deepStrictEqual(a.tabMatches('stetson', tabs).map((x) => x.id), [2]);
  assert.deepStrictEqual(a.prefix('/ask why is the sky blue'), { kind: 'ask', text: 'why is the sky blue' });
  assert.strictEqual(a.prefix('ask me'), null);
});
