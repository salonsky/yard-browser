'use strict';
const test = require('node:test');
const assert = require('node:assert');
const g = require('../src/googleSignin');

test('only Google sign-in pages', () => {
  assert.ok(g.isGoogleSignIn('https://accounts.google.com/v3/signin/identifier?x=1'));
  assert.ok(g.isGoogleSignIn('https://accounts.google.co.uk/'));
  assert.ok(!g.isGoogleSignIn('https://mail.google.com/mail/'));
  assert.ok(!g.isGoogleSignIn('https://accounts.google.com.evil.example/'));
  assert.ok(!g.isGoogleSignIn('http://accounts.google.com/'));
});

test('a current Firefox version and the right format', () => {
  assert.strictEqual(g.firefoxVersion(Date.UTC(2025, 11, 9)), 146);
  assert.strictEqual(g.firefoxVersion(Date.UTC(2026, 11, 19)), 159);
  assert.strictEqual(g.firefoxUA('win32', Date.UTC(2026, 11, 19)), 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:159.0) Gecko/20100101 Firefox/159.0');
});
