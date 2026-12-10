'use strict';
// Yard Recall: find a page you visited by describing it ("the video about
// exercise I watched yesterday"). Yard keeps a short piece of each page's
// words on this computer only; nothing here leaves it unless the person asks
// Yard's AI to look through the list.

const MAX_PAGES = 4000;
const TEXT_CHARS = 1200;

const STOP = new Set(('a an and are as at be but by can did do does for from had has have how i i\'m in into is it its me my of on or '
  + 'our so that the their them then there these they this to was we were what when where which who why will with you your '
  + 'find found look looking looked show see saw seen visit visited visiting open opened watch watched watching read reading '
  + 'website websites site sites page pages web link thing something about again earlier back remember remind please yard '
  + 'one ones just last week weeks yesterday today day days ago month months morning afternoon evening night tonight time recently '
  + 'other before').split(' '));

// Words that hint at the kind of page.
const KINDS = {
  video: /youtube\.com|youtu\.be|vimeo\.com|tiktok\.com|facebook\.com\/.*\/videos|\/watch|\/reel|\/shorts/,
  videos: /youtube\.com|youtu\.be|vimeo\.com|tiktok\.com|\/watch|\/reel|\/shorts/,
  pdf: /\.pdf($|\?)/,
  recipe: /recipe|cook|food/,
  map: /maps\.|\/maps/,
  news: /news|express|guardian|cnc3|ttt\.live|observer|gleaner|nation/,
  shop: /shop|store|amazon|cart|product/,
  post: /facebook|instagram|twitter|x\.com|threads|linkedin/,
};

function stem(w) {
  return w.replace(/'s$/, '').replace(/(ies)$/, 'y').replace(/(ing|ed|es|s)$/, '').replace(/(.)\1$/, '$1');
}
function words(text) {
  return String(text || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w));
}

// "yesterday", "last week", "3 days ago", "this morning" -> [from, to] in ms.
function timeRange(text, now = Date.now()) {
  const t = String(text).toLowerCase();
  const day = 24 * 3600 * 1000;
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  const s0 = start.getTime();
  if (/\b(this morning|earlier today|today)\b/.test(t)) return [s0, now];
  if (/\byesterday\b/.test(t)) return [s0 - day, s0];
  if (/\b(the )?day before yesterday\b/.test(t)) return [s0 - 2 * day, s0 - day];
  let m = t.match(/\b(\d+|two|three|four|five|six)\s+days?\s+ago\b/);
  if (m) {
    const n = { two: 2, three: 3, four: 4, five: 5, six: 6 }[m[1]] || Number(m[1]);
    return [s0 - (n + 1) * day, s0 - (n - 1) * day];
  }
  if (/\bthis week\b/.test(t)) return [s0 - 7 * day, now];
  if (/\blast week\b/.test(t)) return [s0 - 15 * day, s0 - 5 * day];
  if (/\b(the other day|recently|a few days ago)\b/.test(t)) return [s0 - 6 * day, now];
  if (/\bthis month\b/.test(t)) return [s0 - 31 * day, now];
  if (/\blast month\b/.test(t)) return [s0 - 62 * day, s0 - 25 * day];
  m = t.match(/\b(\d+)\s+weeks?\s+ago\b/);
  if (m) { const n = Number(m[1]); return [s0 - (n * 7 + 5) * day, s0 - (n * 7 - 5) * day]; }
  return null;
}

// Does this sound like someone looking for a page they've seen before?
function soundsLikeRecall(text) {
  const t = String(text || '').toLowerCase();
  return /\b(i|we) (saw|visited|watched|read|was (on|looking at|reading|watching)|looked at|found|opened|had open)\b/.test(t)
    || /\b(find|where('s| is| was)?|get back to|go back to|reopen) (that|the|this|my)\b.*\b(site|website|page|video|article|post|link|pdf|recipe|shop|store)\b/.test(t)
    || (/\b(that|the) (site|website|page|video|article|post|link|pdf|recipe)\b/.test(t) && !!timeRange(t))
    || /^(find |where is |where's )?(that|the) (site|website|page|video|article|post|recipe|shop|store) (with|about|that|where|for|on|from)\b/.test(t)
    || /\b(continue|resume|pick up) (what|where) i (was|left)\b/.test(t);
}

function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return ''; } }

// Search the kept pages. history: [{ url, title, time }] (newest first),
// pages: { url: { title, desc, text, at } }.
function search(query, history, pages, now = Date.now(), limit = 6, loose = false) {
  const range = timeRange(query, now);
  const kinds = loose ? [] : Object.keys(KINDS).filter((k) => new RegExp(`\\b${k}\\b`, 'i').test(query));
  const terms = [...new Set(words(query).filter((w) => !KINDS[w]).map(stem))];
  const seen = new Map();
  for (const h of history) {
    if (!h || !/^https?:/.test(h.url)) continue;
    const prev = seen.get(h.url);
    if (prev) { prev.visits += 1; if (h.time > prev.time) prev.time = h.time; continue; }
    seen.set(h.url, { url: h.url, title: h.title || h.url, time: h.time || 0, visits: 1 });
  }
  const out = [];
  for (const e of seen.values()) {
    const p = pages[e.url] || {};
    if (range) {
      const times = [e.time, p.at].filter(Boolean);
      if (!times.some((t) => t >= range[0] && t <= range[1])) continue;
    }
    if (kinds.length && !kinds.some((k) => KINDS[k].test(e.url))) continue;
    const fields = [
      [words(`${e.title} ${p.title || ''}`).map(stem), 4],
      [words(hostOf(e.url).replace(/\.[a-z]+$/, '')).map(stem), 3],
      [words(p.desc).map(stem), 2],
      [words(p.text).map(stem), 1],
    ];
    let score = 0;
    let matched = 0;
    for (const term of terms) {
      let best = 0;
      for (const [list, weight] of fields) {
        if (list.includes(term)) best = Math.max(best, weight);
        else if (term.length >= 4 && list.some((w) => w.startsWith(term))) best = Math.max(best, weight * 0.6);
      }
      if (best) matched += 1;
      score += best;
    }
    if (terms.length) {
      if (matched < Math.max(1, Math.ceil(terms.length * 0.5))) continue;
      score *= matched / terms.length;
    } else if (!range && !kinds.length) continue;
    // Newer and more often visited pages come first among equals.
    const ageDays = Math.max(0, (now - e.time) / 86400000);
    score += Math.min(2, Math.log2(1 + e.visits) * 0.5) + Math.max(0, 1.5 - ageDays / 20);
    out.push({ ...e, desc: p.desc || '', snippet: snippet(p, terms), score });
  }
  out.sort((a, b) => b.score - a.score);
  // "the video about exercise" when it was on a page that isn't a video site:
  // try again without the kind of page.
  if (!out.length && kinds.length) return search(query, history, pages, now, limit, true);
  return out.slice(0, limit);
}

function snippet(p, terms) {
  const text = String(p.desc || p.text || '');
  if (!text) return '';
  const lower = text.toLowerCase();
  let at = -1;
  for (const t of terms) { at = lower.indexOf(t); if (at >= 0) break; }
  const from = Math.max(0, at - 40);
  return (from ? '…' : '') + text.slice(from, from + 120).replace(/\s+/g, ' ').trim();
}

// "Visited yesterday", "Visited 3 days ago" ...
function when(time, now = Date.now()) {
  if (!time) return '';
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  const d = Math.floor((start.getTime() - time) / 86400000) + 1;
  if (time >= start.getTime()) return 'today';
  if (d <= 1) return 'yesterday';
  if (d < 7) return `${d} days ago`;
  if (d < 14) return 'last week';
  if (d < 60) return `${Math.round(d / 7)} weeks ago`;
  return new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

// Pages that should never be kept: sign-in, banking, mail, payments.
const NEVER = /(^|\.)(accounts\.google\.com|login\.|signin\.|auth\.|mail\.google\.com|outlook\.(live|office)\.com|paypal\.com|wipaycaribbean\.com|wipay\.co\.tt)$/;
function keepable(url, bankHosts = []) {
  let u;
  try { u = new URL(url); } catch (_) { return false; }
  if (!/^https?:$/.test(u.protocol)) return false;
  const h = u.hostname.replace(/^www\./, '');
  if (NEVER.test(h)) return false;
  if (bankHosts.some((b) => h === b || h.endsWith(`.${b}`))) return false;
  if (/(token|password|session|auth|code)=/i.test(u.search)) return false;
  if (/\/(login|signin|sign-in|checkout|account|payment)/i.test(u.pathname)) return false;
  return true;
}

// Trim stored pages to the newest MAX_PAGES.
function prune(pages) {
  const list = Object.entries(pages);
  if (list.length <= MAX_PAGES) return pages;
  list.sort((a, b) => (b[1].at || 0) - (a[1].at || 0));
  return Object.fromEntries(list.slice(0, MAX_PAGES));
}

// The code run in the page (isolated world) to read its words.
const READ_PAGE = `(() => {
  if (document.querySelector('input[type=password]')) return null;
  const meta = (n) => { const m = document.querySelector('meta[name="' + n + '"], meta[property="' + n + '"]'); return m ? m.content : ''; };
  const main = document.querySelector('main, article, [role=main]') || document.body;
  return { title: document.title, desc: (meta('description') || meta('og:description')).slice(0, 300),
    text: (main ? main.innerText : '').replace(/\\s+/g, ' ').trim().slice(0, ${TEXT_CHARS}) };
})()`;

module.exports = { search, soundsLikeRecall, timeRange, words, when, keepable, prune, READ_PAGE, TEXT_CHARS, MAX_PAGES };
