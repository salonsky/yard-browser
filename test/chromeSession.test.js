'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { parseSession, CMD } = require('../src/chromeSession');

// Builds SNSS files the way Chromium writes them.
const align = (n) => (n + 3) & ~3;
function pickle(fields) {
  const parts = [];
  for (const f of fields) {
    if (typeof f === 'number') { const b = Buffer.alloc(4); b.writeInt32LE(f); parts.push(b); }
    else if (f.s8 !== undefined) {
      const s = Buffer.from(f.s8, 'utf8');
      const b = Buffer.alloc(4 + align(s.length)); b.writeInt32LE(s.length); s.copy(b, 4); parts.push(b);
    } else {
      const s = Buffer.from(f.s16, 'utf16le');
      const b = Buffer.alloc(4 + align(s.length)); b.writeInt32LE(f.s16.length); s.copy(b, 4); parts.push(b);
    }
  }
  const body = Buffer.concat(parts);
  const head = Buffer.alloc(4); head.writeUInt32LE(body.length);
  return Buffer.concat([head, body, Buffer.alloc(8)]); // trailing fields we don't read
}
const ints = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeInt32LE(x, i * 4)); return b; };
function file(cmds) {
  const parts = [Buffer.from('SNSS'), ints(3)];
  for (const [id, data] of cmds) {
    const h = Buffer.alloc(3); h.writeUInt16LE(data.length + 1); h[2] = id; parts.push(h, data);
  }
  return Buffer.concat(parts);
}
const nav = (tab, index, url, title) => [CMD.UPDATE_TAB_NAVIGATION, pickle([tab, index, { s8: url }, { s16: title }])];

test('reads open tabs in window order, at the selected page', () => {
  const buf = file([
    [CMD.SET_TAB_WINDOW, ints(1, 10)], [CMD.SET_TAB_INDEX_IN_WINDOW, ints(10, 1)],
    nav(10, 0, 'https://a.tt/', 'A'), nav(10, 1, 'https://a.tt/2', 'A2'),
    [CMD.SET_SELECTED_NAVIGATION_INDEX, ints(10, 0)],
    [CMD.SET_TAB_WINDOW, ints(1, 11)], [CMD.SET_TAB_INDEX_IN_WINDOW, ints(11, 0)],
    nav(11, 0, 'https://bank.tt/', 'Bank – Login'),
    [CMD.SET_TAB_WINDOW, ints(1, 12)], nav(12, 0, 'https://closed.tt/', 'Closed'),
    [CMD.TAB_CLOSED, Buffer.concat([ints(12), Buffer.alloc(12)])],
    [CMD.SET_TAB_WINDOW, ints(2, 13)], nav(13, 0, 'https://gone.tt/', 'Gone'),
    [CMD.WINDOW_CLOSED, Buffer.concat([ints(2), Buffer.alloc(12)])],
    [CMD.SET_TAB_WINDOW, ints(1, 14)], [CMD.SET_TAB_INDEX_IN_WINDOW, ints(14, 2)], nav(14, 0, 'chrome://settings/', 'Settings'),
  ]);
  assert.deepStrictEqual(parseSession(buf), [
    { url: 'https://bank.tt/', title: 'Bank – Login' },
    { url: 'https://a.tt/', title: 'A' },
  ]);
});

test('ignores files that are not sessions or are cut short', () => {
  assert.deepStrictEqual(parseSession(Buffer.from('nope')), []);
  const good = file([nav(1, 0, 'https://x.tt/', 'X')]);
  assert.deepStrictEqual(parseSession(good.subarray(0, good.length - 5)), []);
});
