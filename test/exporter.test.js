'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { bookmarksHtml, passwordsCsv, historyCsv } = require('../src/exporter');
const { normalize } = require('../src/bookmarks');

test('bookmarks export keeps roots and folders', () => {
  const list = normalize([
    { url: 'https://a.tt/', title: 'A & B', root: 'bar', folder: [] },
    { url: 'https://b.tt/', title: 'Bank', root: 'bar', folder: ['Money'] },
    { url: 'https://c.tt/', title: 'C', root: 'other', folder: [] },
  ]);
  const html = bookmarksHtml(list, 0);
  assert.match(html, /^<!DOCTYPE NETSCAPE-Bookmark-file-1>/);
  assert.match(html, /PERSONAL_TOOLBAR_FOLDER="true">Bookmarks bar<\/H3>/);
  assert.match(html, /<H3 ADD_DATE="0">Money<\/H3>\n\s+<DL><p>\n\s+<DT><A HREF="https:\/\/b.tt\/"/);
  assert.match(html, />A &amp; B<\/A>/);
  assert.match(html, />Other bookmarks<\/H3>/);
});

test('password CSV uses Chrome columns and keeps passwords exact', () => {
  const out = passwordsCsv([{ origin: 'https://bank.tt', username: 'me', password: '=1+2,"x"' }]);
  assert.strictEqual(out, 'name,url,username,password,note\r\nbank.tt,https://bank.tt/,me,"=1+2,""x""",\r\n');
});

test('history CSV', () => {
  assert.match(historyCsv([{ time: 0, title: 'T', url: 'https://x.tt/' }]), /1970-01-01T00:00:00.000Z,T,https:\/\/x.tt\//);
});
