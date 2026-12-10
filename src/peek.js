'use strict';
// Yard Peek: a quick look at a page without opening it. Reads the page's
// own title, description, picture and first paragraphs from its HTML.

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…' };
function decode(s) {
  return String(s || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}
const clean = (s, n) => decode(String(s || '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, n);

function meta(html, names) {
  for (const n of names) {
    const re = new RegExp(`<meta[^>]+(?:property|name)=["']?${n.replace(':', '\\:')}["']?(?=[\\s/>])[^>]*>`, 'i');
    const tag = html.match(re);
    if (tag) {
      const c = tag[0].match(/content=(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const v = c && (c[1] ?? c[2] ?? c[3]);
      if (v && v.trim()) return v;
    }
  }
  return '';
}

// html: the page's HTML (the first part is enough); url: where it came from.
function parse(html, url) {
  const h = String(html || '').slice(0, 600000);
  const title = clean(meta(h, ['og:title', 'twitter:title']) || (h.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1], 200);
  const desc = clean(meta(h, ['og:description', 'description', 'twitter:description']), 400);
  const site = clean(meta(h, ['og:site_name', 'application-name']), 60);
  let image = meta(h, ['og:image', 'og:image:url', 'twitter:image', 'twitter:image:src']);
  try { image = image ? new URL(decode(image), url).href : ''; } catch (_) { image = ''; }
  if (!/^https:\/\//.test(image)) image = '';
  const body = h.replace(/<(script|style|noscript|svg|nav|header|footer|form)[\s\S]*?<\/\1>/gi, ' ');
  const paras = [];
  for (const m of body.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)) {
    const t = clean(m[1], 600);
    if (t.length > 60 && !/cookie|subscribe|sign up|javascript/i.test(t)) paras.push(t);
    if (paras.join(' ').length > 1400) break;
  }
  return { title, desc, site, image, text: paras.join('\n').slice(0, 3000) };
}

module.exports = { parse, decode };
