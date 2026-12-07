'use strict';

const test = require('node:test');
const assert = require('node:assert');
const bm = require('../src/bookmarks');

test('folders keep their place and order', () => {
  const list = bm.normalize([
    { url: 'https://a/', title: 'A', root: 'bar', folder: [] },
    { url: 'https://b/', title: 'B', root: 'bar', folder: ['Work'] },
    { url: 'https://c/', title: 'C', root: 'bar', folder: ['Work', 'Clients'] },
    { url: 'https://d/', title: 'D', root: 'bar', folder: [] },
    { url: 'https://e/', title: 'E', root: 'other', folder: [] },
  ]);
  assert.deepStrictEqual(bm.entriesFor(list, 'bar').map((e) => e.type === 'folder' ? `[${e.name}]` : e.bookmark.title), ['A', '[Work]', 'D']);
  assert.deepStrictEqual(bm.entriesFor(list, 'bar', ['Work']).map((e) => e.type === 'folder' ? `[${e.name}]` : e.bookmark.title), ['B', '[Clients]']);
  assert.strictEqual(bm.countIn(list, 'bar', ['Work']), 2);
  assert.deepStrictEqual(bm.entriesFor(list, 'other').map((e) => e.bookmark.title), ['E']);
});

test('re-import sorts an old flat import into folders without duplicates', () => {
  const list = bm.normalize([
    { url: 'https://mine/', title: 'Mine' },
    { url: 'https://b/', title: 'B' },
    { url: 'https://a/', title: 'A' },
  ]);
  const r = bm.mergeImport(list, [
    { url: 'https://a/', title: 'A', root: 'bar', folder: [] },
    { url: 'https://b/', title: 'B', root: 'bar', folder: ['Bank'] },
    { url: 'https://new/', title: 'New', root: 'other', folder: ['Recipes'] },
  ]);
  assert.deepStrictEqual([r.added, r.organised], [1, 2]);
  assert.deepStrictEqual(r.list.map((b) => `${b.title}:${b.root}/${b.folder.join('/')}`), ['Mine:bar/', 'A:bar/', 'B:bar/Bank', 'New:other/Recipes']);
  const again = bm.mergeImport(r.list, [{ url: 'https://b/', title: 'B', root: 'other', folder: [] }]);
  assert.deepStrictEqual([again.added, again.organised], [0, 0]);
});
