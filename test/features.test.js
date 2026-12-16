'use strict';
// Keeps "What Yard can do" current: a new version can't be released until
// src/features.json says what's in it, and yardbrowser.com/features is made again.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const f = require('../src/features.json');
const pkg = require('../package.json');
const { build } = require('../tools/make-features');

test('the list is up to date for this version of Yard', () => {
  assert.strictEqual(f.version, pkg.version,
    `src/features.json is for ${f.version} but Yard is ${pkg.version}: add what changed to whatsNew and set version.`);
  assert.strictEqual(f.whatsNew[0].version, pkg.version, 'The newest "What\'s new" entry must be this version.');
  assert.match(f.updated, /^\d{4}-\d{2}-\d{2}$/);
});

test('every feature is complete', () => {
  const names = new Set();
  for (const g of f.groups) {
    assert.ok(g.id && g.title && g.items.length, g.id);
    for (const it of g.items) {
      for (const k of ['name', 'what', 'how']) assert.ok(String(it[k] || '').trim(), `${it.name}: ${k}`);
      assert.ok(Array.isArray(it.on) && it.on.length && it.on.every((o) => o === 'computer' || o === 'android'), it.name);
      assert.ok(!names.has(it.name), `Listed twice: ${it.name}`);
      names.add(it.name);
      if (it.since) assert.match(it.since, /^\d+\.\d+\.\d+$/);
    }
  }
  for (const r of f.whatsNew) assert.ok(r.items.length && /^\d{4}-\d{2}-\d{2}$/.test(r.date), r.version);
});

test('yardbrowser.com/features was made from the latest list', () => {
  // Windows checkouts can turn line endings into CRLF; compare the words, not the line endings.
  const lf = (t) => t.replace(/\r\n/g, '\n');
  const file = fs.readFileSync(path.join(__dirname, '..', 'site', 'features.html'), 'utf8');
  assert.strictEqual(lf(file), lf(build()), 'Run: node tools/make-features.js');
});
