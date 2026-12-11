'use strict';
const test = require('node:test');
const assert = require('node:assert');
const sc = require('../src/sessionCookies');

test('only session cookies are kept', () => {
  const list = sc.keepable([
    { name: 'ESTSAUTH', value: 'a', domain: 'login.microsoftonline.com', session: true },
    { name: 'remember', value: 'b', domain: '.example.com', session: false, expirationDate: 9e9 },
  ]);
  assert.deepStrictEqual(list.map((c) => c.name), ['ESTSAUTH']);
});

test('host-only and __Host- cookies are put back without a domain', () => {
  const d = sc.toSetDetails({ name: '__Host-x', value: '1', domain: 'outlook.office.com', hostOnly: true, path: '/', secure: true, httpOnly: true, sameSite: 'no_restriction', session: true });
  assert.strictEqual(d.url, 'https://outlook.office.com/');
  assert.strictEqual(d.domain, undefined);
  assert.strictEqual(d.sameSite, 'no_restriction');
  assert.strictEqual(d.httpOnly, true);
});

test('domain cookies keep their domain and path', () => {
  const d = sc.toSetDetails({ name: 'a', value: '1', domain: '.live.com', hostOnly: false, path: '/owa', secure: true, session: true });
  assert.strictEqual(d.url, 'https://live.com/owa');
  assert.strictEqual(d.domain, '.live.com');
});

test('old or broken saves are ignored', () => {
  const now = Date.now();
  const text = sc.pack([{ name: 'a', value: '1', domain: 'x.com', session: true }], now - sc.MAX_AGE_MS - 1000);
  assert.deepStrictEqual(sc.unpack(text, now), []);
  assert.deepStrictEqual(sc.unpack('not json', now), []);
  assert.strictEqual(sc.unpack(sc.pack([{ name: 'a', value: '1', domain: 'x.com', session: true }], now), now).length, 1);
});
