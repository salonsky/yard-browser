'use strict';
// "Think it through": four plain questions to ask about any article, with
// what Yard can see on the page to help answer them. No AI and no account:
// the page is read on this computer, and the only searches are the ones the
// reader asks for, which open on the other side with Side by Side.

// Runs inside the page (in an isolated world), and returns what the page says about itself.
const READ_PAGE = `(() => {
  const meta = (sel) => { const m = document.querySelector(sel); return m ? (m.getAttribute('content') || m.getAttribute('datetime') || m.textContent || '').trim() : ''; };
  const ld = [];
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try { const j = JSON.parse(s.textContent); (Array.isArray(j) ? j : (j['@graph'] || [j])).forEach((x) => ld.push(x)); } catch (_) {}
  }
  const art = ld.find((x) => x && /Article|Posting|Report|Blog/i.test([].concat(x['@type'] || '').join(' '))) || {};
  const name = (a) => [].concat(a || []).map((x) => (typeof x === 'string' ? x : x && x.name) || '').filter(Boolean).join(', ');
  const h1 = document.querySelector('h1');
  const text = (document.body && document.body.innerText || '').slice(0, 200000);
  return {
    title: document.title || '',
    headline: meta('meta[property="og:title"]') || (art.headline || '') || (h1 ? h1.innerText : ''),
    site: meta('meta[property="og:site_name"]') || name(art.publisher) || '',
    author: meta('meta[name="author"]') || name(art.author) || meta('meta[property="article:author"]') || meta('[rel="author"]') || meta('.byline, .author, [itemprop="author"]'),
    published: meta('meta[property="article:published_time"]') || art.datePublished || meta('meta[name="date"]') || meta('meta[itemprop="datePublished"]') || meta('time[datetime]'),
    modified: meta('meta[property="article:modified_time"]') || art.dateModified || '',
    words: text.split(/\\s+/).filter(Boolean).length,
    sponsored: /\\b(sponsored( content| post)?|paid partnership|advertorial|affiliate link|we may earn a commission|promoted content)\\b/i.test(text),
    comments: !!document.querySelector('#comments, .comments, [id*="comment"]'),
  };
})()`;

const LOUD = /\b(shocking|you won'?t believe|miracle|secret they|exposed|destroys|must see|share before|banned|100% (true|proof))\b/i;

// Plain notes about the page for each question. Never a verdict: the reader decides.
function review(page, url, now = Date.now()) {
  const p = page || {};
  let host = '';
  try { host = new URL(url).hostname.replace(/^www\./, ''); } catch (_) { /* not a web page */ }
  const headline = clean(p.headline || p.title).slice(0, 200);
  const notes = { who: [], when: [], want: [], others: [] };

  const author = clean(p.author).replace(/^by\s+/i, '').slice(0, 120);
  const site = clean(p.site).slice(0, 80) || host;
  if (author && !/^https?:/i.test(author)) notes.who.push({ ok: true, text: `Written by ${author}.` });
  else notes.who.push({ ok: false, text: 'No writer is named. Be more careful with pages that don’t say who wrote them.' });
  notes.who.push({ ok: null, text: `Published on ${site}${site !== host && host ? ` (${host})` : ''}. Is this site known for this topic?` });
  if (!/^https:/i.test(String(url))) notes.who.push({ ok: false, text: 'This page is not secure (no https).' });

  const pub = date(p.published);
  const mod = date(p.modified);
  if (pub) {
    const days = Math.floor((now - pub.getTime()) / 86400000);
    const ago = days < 1 ? 'today' : days < 2 ? 'yesterday' : days < 60 ? `${days} days ago` : days < 730 ? `${Math.round(days / 30)} months ago` : `${Math.floor(days / 365)} years ago`;
    notes.when.push({ ok: days < 365, text: `Published ${pub.toISOString().slice(0, 10)}, ${ago}.` });
    if (days >= 365) notes.when.push({ ok: false, text: 'This is over a year old. Check that it is still true today.' });
  } else {
    notes.when.push({ ok: false, text: 'No date is given. Without a date, you can’t tell if it is still true.' });
  }
  if (mod && pub && mod.getTime() - pub.getTime() > 86400000) notes.when.push({ ok: null, text: `Changed since: ${mod.toISOString().slice(0, 10)}.` });

  if (p.sponsored) notes.want.push({ ok: false, text: 'The page mentions sponsorship, paid partnerships or affiliate links. Someone may be paying for it.' });
  const caps = headline.replace(/[^A-Za-z]/g, '');
  if (LOUD.test(headline) || /!{2,}/.test(headline) || (caps.length > 12 && caps === caps.toUpperCase())) {
    notes.want.push({ ok: false, text: 'The headline is loud or dramatic. Pages like this often want a reaction more than to inform.' });
  }
  notes.want.push({ ok: null, text: 'Ask yourself: what does this page want me to do, buy, share or believe? Who gains if I do?' });

  notes.others.push({ ok: null, text: 'Good information usually appears in more than one trusted place. See what others say.' });
  return { host, headline, site, words: Number(p.words) || 0, notes, queries: queries(headline, host) };
}

function clean(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

function date(s) {
  const d = new Date(String(s || '').trim());
  return Number.isNaN(d.getTime()) || d.getFullYear() < 1995 ? null : d;
}

// The searches for "what do other sources say": the headline's main words, without this site.
const LOUD_WORDS = /^(shocking|breaking|exclusive|watch|must|see|wow|omg|urgent|unbelievable|amazing|insane|viral)$/i;
const STOP = new Set('a an the and or but of to in on at for with from by is are was were be been it its this that these those as about after over into than then what why how who when your you our we they he she his her their them not no new news says said will can could would should has have had do does did more most just also out up'.split(' '));
function queries(headline, host) {
  const head = clean(headline).split(/\s[|–—-]\s/)[0];
  const words = head.replace(/[“”"'‘’!?:;,.()[\]]/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w.toLowerCase()) && !LOUD_WORDS.test(w));
  const key = words.slice(0, 9).join(' ');
  if (!key) return null;
  return {
    others: host ? `${key} -site:${host}` : key,
    factCheck: `${key} fact check`,
  };
}

module.exports = { READ_PAGE, review, queries };
