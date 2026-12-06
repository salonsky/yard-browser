'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveInput, SEARCH_URL } = require('../src/address');
const { isBlockedHost } = require('../src/blocklist');

test('full URLs are kept', () => {
  assert.equal(resolveInput('https://example.com/a?b=1'), 'https://example.com/a?b=1');
  assert.equal(resolveInput('http://example.com'), 'http://example.com');
});

test('bare domains get https', () => {
  assert.equal(resolveInput('example.com'), 'https://example.com');
  assert.equal(resolveInput('shop.example.co.tt/menu'), 'https://shop.example.co.tt/menu');
  assert.equal(resolveInput('  aismartbooking.com  '), 'https://aismartbooking.com');
});

test('localhost and IPs use http', () => {
  assert.equal(resolveInput('localhost:3000'), 'http://localhost:3000');
  assert.equal(resolveInput('192.168.0.1'), 'http://192.168.0.1');
});

test('other text becomes a search', () => {
  assert.equal(resolveInput('barber shop arima'), SEARCH_URL + 'barber%20shop%20arima');
  assert.equal(resolveInput('weather'), SEARCH_URL + 'weather');
});

test('dangerous schemes never load, they become a search', () => {
  for (const bad of ['file:///C:/Windows/win.ini', 'javascript:alert(1)', 'data:text/html,hi']) {
    assert.ok(resolveInput(bad).startsWith(SEARCH_URL), bad);
  }
});

test('empty input gives nothing', () => {
  assert.equal(resolveInput('   '), null);
  assert.equal(resolveInput(null), null);
});

test('ad hosts and their subdomains are blocked, others are not', () => {
  assert.equal(isBlockedHost('doubleclick.net'), true);
  assert.equal(isBlockedHost('ad.doubleclick.net'), true);
  assert.equal(isBlockedHost('example.com'), false);
  assert.equal(isBlockedHost('notdoubleclick.net'), false);
});
