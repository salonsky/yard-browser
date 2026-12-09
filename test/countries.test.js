'use strict';
const test = require('node:test');
const assert = require('node:assert');
const c = require('../src/countries');

test('profiles and guesses', () => {
  assert.strictEqual(c.guess('America/Jamaica', 'US'), 'JM');
  assert.strictEqual(c.guess('America/La_Paz', 'TT'), 'TT');
  assert.strictEqual(c.guess('Europe/London', 'GB'), 'GB');
  assert.strictEqual(c.guess('', ''), 'TT');
  assert.strictEqual(c.guess('America/La_Paz', 'US'), 'TT');
  assert.strictEqual(c.guess('America/La_Paz', 'BB'), 'BB');
  assert.strictEqual(c.guess('America/Bogota', 'JM'), 'JM');
  assert.strictEqual(c.guess('America/New_York', 'US'), 'US');
  const jm = c.profile('jm');
  assert.strictEqual(jm.name, 'Jamaica');
  assert.strictEqual(jm.currency, 'JMD');
  assert.ok(jm.banks.length && jm.news.length);
  const us = c.profile('US');
  assert.strictEqual(us.name, 'United States');
  assert.deepStrictEqual(us.banks, []);
});

test('what sounds local depends on the country', () => {
  assert.ok(c.isLocal('barber in Arima', c.profile('TT')));
  assert.ok(!c.isLocal('barber in Arima', c.profile('JM')));
  assert.ok(c.isLocal('barber in Montego Bay', c.profile('JM')));
  assert.ok(c.isLocal('pizza near me', c.profile('GB')));
  assert.ok(c.isLocal('jobs in united kingdom', c.profile('GB')));
});

test('search boost follows the country', () => {
  const { searchUrl } = require('../src/address');
  assert.strictEqual(searchUrl('barbers near me', 'google', true, c.profile('JM')), 'https://www.google.com/search?q=barbers%20near%20me&gl=jm');
  assert.strictEqual(searchUrl('barbers near me', 'brave', true, c.profile('BB')), 'https://search.brave.com/search?q=barbers%20near%20me%20Barbados');
  assert.strictEqual(searchUrl('hotels in the bahamas', 'brave', true, c.profile('BS')), 'https://search.brave.com/search?q=hotels%20in%20the%20bahamas');
  assert.strictEqual(searchUrl('x', 'bing', true, c.profile('GY')), 'https://www.bing.com/search?q=x&cc=GY');
});
