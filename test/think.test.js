'use strict';
const test = require('node:test');
const assert = require('node:assert');
const vm = require('vm');
const t = require('../src/think');

const NOW = Date.parse('2026-12-18T12:00:00Z');

test('a well-made article: writer, date and searches', () => {
  const r = t.review({ headline: 'Arima council opens new market | Trinidad Express', site: 'Trinidad Express', author: 'By Jane Doe', published: '2026-12-10T08:00:00Z', words: 900 }, 'https://trinidadexpress.com/news/x', NOW);
  assert.strictEqual(r.notes.who[0].text, 'Written by Jane Doe.');
  assert.match(r.notes.when[0].text, /2026-12-10, 8 days ago/);
  assert.strictEqual(r.notes.when.length, 1);
  assert.strictEqual(r.queries.others, 'Arima council opens market -site:trinidadexpress.com');
  assert.strictEqual(r.queries.factCheck, 'Arima council opens market fact check');
});

test('warning signs: no writer, no date, loud headline, sponsored', () => {
  const r = t.review({ headline: 'SHOCKING miracle cure doctors HATE!!!', sponsored: true }, 'http://cures.example/x', NOW);
  assert.strictEqual(r.notes.who[0].ok, false);
  assert.ok(r.notes.who.some((n) => /not secure/.test(n.text)));
  assert.strictEqual(r.notes.when[0].ok, false);
  assert.ok(r.notes.want.some((n) => /sponsorship/.test(n.text)));
  assert.ok(r.notes.want.some((n) => /loud or dramatic/.test(n.text)));
});

test('old pages are flagged', () => {
  const r = t.review({ headline: 'Budget 2021', published: '2021-10-04' }, 'https://gov.tt/b', NOW);
  assert.match(r.notes.when[0].text, /5 years ago/);
  assert.ok(r.notes.when.some((n) => /over a year old/.test(n.text)));
});

test('the page reader runs and finds JSON-LD and meta tags', () => {
  const metas = {
    'meta[property="og:title"]': 'Heat wave hits Port of Spain',
    'meta[property="og:site_name"]': 'Newsday',
    'meta[property="article:published_time"]': '2026-12-01',
  };
  const document = {
    title: 'Heat wave',
    body: { innerText: 'This is sponsored content about a heat wave.' },
    querySelector: (sel) => (metas[sel] ? { getAttribute: (k) => (k === 'content' ? metas[sel] : null), textContent: '' } : null),
    querySelectorAll: () => [{ textContent: JSON.stringify({ '@type': 'NewsArticle', author: { name: 'Sam Lee' } }) }],
  };
  const page = vm.runInNewContext(t.READ_PAGE, { document });
  assert.strictEqual(page.headline, 'Heat wave hits Port of Spain');
  assert.strictEqual(page.site, 'Newsday');
  assert.strictEqual(page.author, 'Sam Lee');
  assert.strictEqual(page.published, '2026-12-01');
  assert.strictEqual(page.sponsored, true);
});
