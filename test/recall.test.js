'use strict';
const test = require('node:test');
const assert = require('node:assert');
const r = require('../src/recall');

const now = new Date('2026-12-10T15:00:00').getTime();
const day = 86400000;
const history = [
  { url: 'https://www.youtube.com/watch?v=abc', title: 'Ten minute morning workout', time: now - day - 3600000 },
  { url: 'https://example.com/blog/navy-gold', title: 'Studio Nine', time: now - 8 * day },
  { url: 'https://www.barbersupply.tt/clippers', title: 'Clippers – Barber Supply', time: now - 2 * 3600000 },
  { url: 'https://cookbook.test/pelau', title: 'Pelau', time: now - 3 * day },
];
const pages = {
  'https://www.youtube.com/watch?v=abc': { title: 'Ten minute morning workout', desc: 'A quick exercise routine', text: 'stretching and exercises for beginners' },
  'https://example.com/blog/navy-gold': { title: 'Studio Nine', desc: 'A design studio', text: 'Our website uses a deep navy and champagne gold colour scheme' },
  'https://cookbook.test/pelau': { title: 'Pelau', desc: 'One-pot chicken pelau recipe', text: 'brown the chicken in sugar' },
};

test('finds pages by description and time', () => {
  assert.strictEqual(r.search('find the video I watched yesterday about exercise', history, pages, now)[0].url, 'https://www.youtube.com/watch?v=abc');
  assert.strictEqual(r.search('that website with the navy and gold design', history, pages, now)[0].url, 'https://example.com/blog/navy-gold');
  assert.strictEqual(r.search('chicken recipe from the other day', history, pages, now)[0].url, 'https://cookbook.test/pelau');
  assert.deepStrictEqual(r.search('the video about exercise from last month', history, pages, now), []);
  assert.strictEqual(r.search('clippers', history, pages, now)[0].url, 'https://www.barbersupply.tt/clippers');
});

test('knows recall questions and private pages', () => {
  assert.ok(r.soundsLikeRecall('find the video I watched yesterday'));
  assert.ok(r.soundsLikeRecall('that site I saw last week about tiles'));
  assert.ok(!r.soundsLikeRecall('best clippers for fades'));
  assert.ok(!r.soundsLikeRecall('what is osteoarthritis'));
  assert.ok(!r.keepable('https://accounts.google.com/signin'));
  assert.ok(!r.keepable('https://republiconline.republictt.com/home', ['republictt.com']));
  assert.ok(!r.keepable('https://shop.test/checkout/pay'));
  assert.ok(r.keepable('https://cnc3.co.tt/news/story'));
  assert.strictEqual(r.when(now - day, now), 'yesterday');
});

test('a kind of page that does not match is dropped, not the search', () => {
  const h = [{ url: 'https://gym.test/workout', title: 'Morning workout', time: now - 3600000 }];
  const p = { 'https://gym.test/workout': { desc: 'exercise routine' } };
  assert.strictEqual(r.search('the video about exercise', h, p, now)[0].url, 'https://gym.test/workout');
  assert.ok(r.soundsLikeRecall('that website with the navy and gold design'));
});
