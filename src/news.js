'use strict';
// Local headlines for the start page, read from the news sites' own RSS
// feeds. Yard shows the headline and links to the article on their site.

// The default list (Trinidad and Tobago); other countries' lists are in
// countries.js.
const SOURCES = require('./countries').profile('TT').news;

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

// The story's picture, if the feed gives one: media:content,
// media:thumbnail, an image enclosure, or the first real <img> in the text.
function imageOf(b) {
  const attr = (re) => { const m = b.match(re); return m ? m[1] : ''; };
  const cands = [
    attr(/<media:content\b[^>]*?url=["']([^"']+)["'][^>]*?(?:medium=["']image["']|type=["']image\/[^"']+["'])/i),
    attr(/<media:content\b[^>]*?(?:medium=["']image["']|type=["']image\/[^"']+["'])[^>]*?url=["']([^"']+)["']/i),
    attr(/<media:thumbnail\b[^>]*?url=["']([^"']+)["']/i),
    attr(/<enclosure\b[^>]*?url=["']([^"']+)["'][^>]*?type=["']image\/[^"']+["']/i),
    attr(/<enclosure\b[^>]*?type=["']image\/[^"']+["'][^>]*?url=["']([^"']+)["']/i),
    attr(/<link\b[^>]*?rel=["']enclosure["'][^>]*?href=["']([^"']+\.(?:jpe?g|png|webp)[^"']*)["']/i),
    attr(/<media:content\b[^>]*?url=["']([^"']+\.(?:jpe?g|png|webp)(?:\?[^"']*)?)["']/i),
  ];
  // An <img> inside the description, often HTML-escaped; skip 1-pixel trackers.
  const body = (tag(b, 'content:encoded') + tag(b, 'description') + tag(b, 'content'))
    .replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  for (const m of body.matchAll(/<img\b[^>]*>/gi)) {
    if (/\b(width|height)=["']?1["'\s>]/i.test(m[0])) continue;
    const src = (m[0].match(/\bsrc=["']([^"']+)["']/i) || [])[1];
    if (src) { cands.push(src); break; }
  }
  for (const c of cands) {
    const u = String(c || '').replace(/&amp;/g, '&').trim();
    if (/^https:\/\//i.test(u)) return u.slice(0, 1000);
  }
  return '';
}

// RSS <item> or Atom <entry> → [{ title, link, date, image }]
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
    if (title && /^https?:\/\//i.test(link)) out.push({ title: title.slice(0, 200), link, date, image: imageOf(b) });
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
