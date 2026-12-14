'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { route, RULES, MAX_QUICK_CHARS } = require('../src/router');
const { SEARCH_ENGINES, searchUrl } = require('../src/address');

const pick = (q) => route(q).engine;

test('code and building go to Claude', () => {
  assert.strictEqual(pick('fix this python error in my script'), 'claude');
  assert.strictEqual(pick('write a regex for phone numbers'), 'claude');
  assert.strictEqual(pick('build me an app for booking cuts'), 'claude');
  assert.strictEqual(pick('why is my html page blank ```<div>```'), 'claude');
});

test('documents and numbers go to Claude', () => {
  assert.strictEqual(pick('what should a loan agreement say about early payment'), 'claude');
  assert.strictEqual(pick('calculate my shop budget for 3 chairs'), 'claude');
});

test('live facts go to Perplexity', () => {
  assert.strictEqual(pick('weather in Arima today'), 'perplexity');
  assert.strictEqual(pick('USD to TTD exchange rate'), 'perplexity');
  assert.strictEqual(pick('who won the match last night, latest score'), 'perplexity');
});

test('everyday writing and quick questions go to ChatGPT', () => {
  assert.strictEqual(pick('rewrite this message so it sounds friendlier'), 'chatgpt');
  assert.strictEqual(pick('translate good morning into Spanish'), 'chatgpt');
  assert.strictEqual(pick('how many ounces in a pound'), 'chatgpt');
  assert.strictEqual(route('how many ounces in a pound').job, 'quick');
});

test('long requests go to Claude', () => {
  assert.strictEqual(pick('x'.repeat(MAX_QUICK_CHARS + 1)), 'claude');
  assert.strictEqual(route('a\nb\nc\nd').job, 'long');
});

test('code rules win over live words', () => {
  assert.strictEqual(pick('latest javascript news'), 'claude');
});

test('empty and odd input never throws', () => {
  for (const v of ['', null, undefined, 42, '   ']) assert.ok(route(v).engine);
});

test('every rule names a real engine and a valid pattern', () => {
  for (const r of RULES) {
    assert.ok(SEARCH_ENGINES[r.engine] && SEARCH_ENGINES[r.engine].ai, r.engine);
    assert.doesNotThrow(() => new RegExp(r.re, 'i'));
    assert.ok(r.reason);
  }
});

test('auto engine opens the picked site with the question', () => {
  const u = searchUrl('weather in Arima today', 'auto');
  assert.ok(u.startsWith('https://www.perplexity.ai/search?q='), u);
  assert.ok(searchUrl('fix this bug', 'auto').startsWith('https://claude.ai/new?q='));
  assert.ok(searchUrl('how tall is Everest', 'auto').startsWith('https://chatgpt.com/?q='));
});
