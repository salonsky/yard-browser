'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { parseFeed, merge } = require('../src/news');

test('reads RSS and Atom feeds', () => {
  const rss = `<rss><channel><title>CNC3</title>
    <item><title><![CDATA[PM speaks on budget &amp; jobs]]></title><link>https://www.cnc3.co.tt/a/</link><pubDate>Tue, 08 Dec 2026 14:00:00 +0000</pubDate></item>
    <item><title>No link</title></item></channel></rss>`;
  assert.deepStrictEqual(parseFeed(rss), [{ title: 'PM speaks on budget & jobs', link: 'https://www.cnc3.co.tt/a/', date: Date.parse('2026-12-08T14:00:00Z') }]);
  const atom = '<feed><entry><title>Rain warning</title><link href="https://ttt.live/r"/><updated>2026-12-09T10:00:00Z</updated></entry></feed>';
  assert.strictEqual(parseFeed(atom)[0].link, 'https://ttt.live/r');
});

test('merge keeps newest, limits per source and drops repeats', () => {
  const a = { source: 'A', items: [1, 2, 3, 4].map((n) => ({ title: `A${n}`, link: 'https://a', date: n })) };
  const b = { source: 'B', items: [{ title: 'a4', link: 'https://b', date: 10 }, { title: 'B1', link: 'https://b', date: 9 }] };
  assert.deepStrictEqual(merge([a, b], 4).map((x) => x.title), ['a4', 'B1', 'A3', 'A2']);
});
