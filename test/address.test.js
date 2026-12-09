'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveInput, searchUrl, SEARCH_ENGINES } = require('../src/address');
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
  assert.equal(resolveInput('barber shop arima'), searchUrl('barber shop arima'));
  assert.equal(resolveInput('weather'), searchUrl('weather'));
});

test('dangerous schemes never load, they become a search', () => {
  for (const bad of ['file:///C:/Windows/win.ini', 'javascript:alert(1)', 'data:text/html,hi']) {
    assert.ok(resolveInput(bad).startsWith(SEARCH_ENGINES.brave.url), bad);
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

test('the chosen search engine is used', () => {
  assert.equal(resolveInput('weather', 'google'), 'https://www.google.com/search?q=weather');
  assert.equal(resolveInput('weather', 'duckduckgo'), 'https://duckduckgo.com/?q=weather');
  assert.ok(resolveInput('weather', 'nonsense').startsWith(SEARCH_ENGINES.brave.url));
});

test('local search boost', () => {
  const { searchUrl, isLocal } = require('../src/address');
  assert.ok(isLocal('barbers near me'));
  assert.ok(isLocal('hardware in Arima'));
  assert.ok(!isLocal('python tutorial'));
  assert.strictEqual(searchUrl('barbers near me', 'google', true), 'https://www.google.com/search?q=barbers%20near%20me&gl=tt');
  assert.strictEqual(searchUrl('barbers near me', 'bing', true), 'https://www.bing.com/search?q=barbers%20near%20me&cc=TT');
  assert.strictEqual(searchUrl('barbers near me', 'brave', true), 'https://search.brave.com/search?q=barbers%20near%20me%20Trinidad%20and%20Tobago');
  assert.strictEqual(searchUrl('doubles in Trinidad', 'brave', true), 'https://search.brave.com/search?q=doubles%20in%20Trinidad');
  assert.strictEqual(searchUrl('x', 'brave'), 'https://search.brave.com/search?q=x');
});
