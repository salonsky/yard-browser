'use strict';
const test = require('node:test');
const assert = require('node:assert');
const w = require('../src/workmode');

test('site list cleaning', () => {
  assert.deepStrictEqual(w.cleanSites('https://www.AISmartBooking.com/dash\ninstagram.com, *.paypal.com  bad_site junk'), ['aismartbooking.com', 'instagram.com', 'paypal.com']);
});

test('only listed sites, their subdomains and sign-in pages are allowed', () => {
  const sites = ['aismartbooking.com', 'paypal.com'];
  assert.ok(w.allowed('https://app.aismartbooking.com/today', sites));
  assert.ok(w.allowed('https://www.paypal.com/', sites));
  assert.ok(w.allowed('https://accounts.google.com/o/oauth2', sites));
  assert.ok(!w.allowed('https://youtube.com/', sites));
  assert.ok(!w.allowed('https://evilpaypal.com/', sites));
});

test('PIN hashing', () => {
  assert.ok(!w.validPin('12a4'));
  const { salt, hash } = w.hashPin('2468');
  assert.ok(w.checkPin('2468', salt, hash));
  assert.ok(!w.checkPin('2469', salt, hash));
});
