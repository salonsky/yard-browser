'use strict';
// Local headlines for the start page, read from the news sites' own RSS
// feeds. Yard shows the headline and links to the article on their site.

const SOURCES = [
  { id: 'cnc3', name: 'CNC3', url: 'https://www.cnc3.co.tt/feed/' },
  { id: 'ttt', name: 'TTT News', url: 'https://ttt.live/feed/' },
  { id: 'express', name: 'Trinidad Express', url: 'https://trinidadexpress.com/search/?f=rss&t=article&l=20&s=start_time&sd=desc' },
];

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
function decode(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => (ENTITIES[n.toLowerCase()] !== undefined ? ENTITIES[n.toLowerCase()] : m))
    .replace(/\s+/g, ' ')
    .trim();
}

const tag = (block, name) => {
  const m = block.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? m[1] : '';
};

// RSS <item> or Atom <entry> → [{ title, link, date }]
function parseFeed(xml) {
  const text = String(xml || '');
  const out = [];
  const blocks = text.match(/<item\b[\s\S]*?<\/item>/gi) || text.match(/<entry\b[\s\S]*?<\/entry>/gi) || [];
  for (const b of blocks.slice(0, 30)) {
    const title = decode(tag(b, 'title'));
    let link = decode(tag(b, 'link'));
    if (!link) { const m = b.match(/<link\b[^>]*href=["']([^"']+)["']/i); link = m ? m[1] : ''; }
    const when = decode(tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated') || tag(b, 'dc:date'));
    const date = Date.parse(when) || 0;
    if (title && /^https?:\/\//i.test(link)) out.push({ title: title.slice(0, 200), link, date });
  }
  return out;
}

// Newest first, a few per source so one site can't fill the list.
function merge(lists, max = 6, perSource = 3) {
  const all = [];
  for (const { source, items } of lists) for (const it of items.slice(0, perSource)) all.push({ ...it, source });
  all.sort((a, b) => b.date - a.date);
  const seen = new Set();
  return all.filter((x) => { const k = x.title.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, max);
}

module.exports = { SOURCES, parseFeed, merge, decode };
