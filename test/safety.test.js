'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { ThreatList, parseList } = require('../src/safety');

test('parses domain lists and ignores comments', () => {
  const s = parseList('# Title\n\nbad.example\n*.evil.test\n0.0.0.0 worse.example\nnot a domain\n');
  assert.deepStrictEqual([...s].sort(), ['bad.example', 'evil.test', 'worse.example']);
});

test('matches a listed domain and its subdomains only', () => {
  const t = new ThreatList();
  t.load('bad.example\nlogin-bank.co.tt\n');
  assert.strictEqual(t.match('bad.example'), 'bad.example');
  assert.strictEqual(t.match('WWW.Bad.Example.'), 'bad.example');
  assert.strictEqual(t.match('secure.login-bank.co.tt'), 'login-bank.co.tt');
  assert.strictEqual(t.match('notbad.example'), null);
  assert.strictEqual(t.match('example'), null);
  assert.strictEqual(t.match('co.tt'), null);
});
