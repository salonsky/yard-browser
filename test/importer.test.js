'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const importer = require('../src/importer');

test('parseCsv handles quotes, commas, newlines and BOM', () => {
  const rows = importer.parseCsv('﻿a,b,c\r\n"x, y","he said ""hi""","multi\nline"\n\n1,,3');
  assert.deepStrictEqual(rows, [['a', 'b', 'c'], ['x, y', 'he said "hi"', 'multi\nline'], ['1', '', '3']]);
});

test('credentialsFromCsv reads a Chrome export and skips apps and blanks', () => {
  const csv = 'name,url,username,password,note\n'
    + 'aismartbooking.com,https://aismartbooking.com/login,stetson@example.com,"p,ss""1",\n'
    + 'app,android://abc@com.example/,me,pw,\n'
    + 'empty,https://x.com/,me,,\n'
    + 'local,http://localhost:3000/a,,secret,\n';
  const out = importer.credentialsFromCsv(csv);
  assert.strictEqual(out.valid, true);
  assert.strictEqual(out.skipped, 2);
  assert.deepStrictEqual(out.items, [
    { origin: 'https://aismartbooking.com', username: 'stetson@example.com', password: 'p,ss"1' },
    { origin: 'http://localhost:3000', username: '', password: 'secret' },
  ]);
  assert.strictEqual(importer.credentialsFromCsv('a,b\n1,2').valid, false);
});

test('finds Chrome profiles and reads bookmarks bar first, no duplicates', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'yard-imp-'));
  const dir = path.join(root, 'User Data');
  fs.mkdirSync(path.join(dir, 'Default'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'Profile 1'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'Local State'), JSON.stringify({
    profile: { info_cache: { Default: { name: 'Stetson' }, 'Profile 1': { name: 'Wife' }, '../evil': { name: 'x' } } },
  }));
  const profiles = importer.listProfiles(dir);
  assert.deepStrictEqual(profiles.map((p) => p.dir), ['Default', 'Profile 1']);
  const found = importer.findBrowsers([{ id: 'chrome', name: 'Google Chrome', dir }, { id: 'edge', name: 'Edge', dir: path.join(root, 'none') }]);
  assert.deepStrictEqual(found.map((b) => b.id), ['chrome']);

  const file = path.join(dir, 'Default', 'Bookmarks');
  fs.writeFileSync(file, JSON.stringify({ roots: {
    other: { children: [{ type: 'url', name: 'Other', url: 'https://other.example/' }] },
    bookmark_bar: { children: [
      { type: 'url', name: 'Bar', url: 'https://bar.example/' },
      { type: 'folder', name: 'Folder', children: [{ type: 'url', name: 'Nested', url: 'https://nested.example/' },
        { type: 'url', name: 'JS', url: 'javascript:alert(1)' }] },
      { type: 'url', name: 'Dup', url: 'https://other.example/' },
    ] },
  } }));
  const got = importer.readBookmarks(file);
  assert.deepStrictEqual(got.map((b) => b.title), ['Bar', 'Nested', 'Dup']);
  assert.deepStrictEqual(got.map((b) => [b.root, b.folder.join('/')]), [['bar', ''], ['bar', 'Folder'], ['bar', '']]);
  fs.rmSync(root, { recursive: true, force: true });
});

test('reads Chrome history from SQLite with correct times', async () => {
  const init = require('sql.js/dist/sql-wasm.js');
  const SQL = await init();
  const db = new SQL.Database();
  db.run('CREATE TABLE urls (id INTEGER PRIMARY KEY, url TEXT, title TEXT, visit_count INTEGER, last_visit_time INTEGER, hidden INTEGER)');
  const when = Date.UTC(2026, 11, 1, 12, 0, 0);
  const webkit = (ms) => (ms + 11644473600000) * 1000;
  db.run('INSERT INTO urls (url,title,last_visit_time,hidden) VALUES (?,?,?,0)', ['https://a.example/', 'A', webkit(when)]);
  db.run('INSERT INTO urls (url,title,last_visit_time,hidden) VALUES (?,?,?,0)', ['https://b.example/', 'B', webkit(when + 60000)]);
  db.run('INSERT INTO urls (url,title,last_visit_time,hidden) VALUES (?,?,?,1)', ['https://hidden.example/', 'H', webkit(when)]);
  db.run('INSERT INTO urls (url,title,last_visit_time,hidden) VALUES (?,?,?,0)', ['chrome://settings', 'S', webkit(when)]);
  const file = path.join(os.tmpdir(), `yard-hist-${process.pid}.db`);
  fs.writeFileSync(file, Buffer.from(db.export()));
  const rows = await importer.readHistory(file, 10);
  assert.deepStrictEqual(rows, [
    { url: 'https://b.example/', title: 'B', time: when + 60000 },
    { url: 'https://a.example/', title: 'A', time: when },
  ]);
  fs.rmSync(file, { force: true });
});
