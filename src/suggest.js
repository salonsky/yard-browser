'use strict';

// Suggestions while typing: what you typed, pages from your history and
// bookmarks, and (optionally) the search engine's own suggestions.

const { looksLikeAddress } = require('./address');

const strip = (url) => String(url).replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch (_) { return ''; } };

// history: [{url,title,time}] newest first; bookmarks: [{url,title}]
function localMatches(text, history, bookmarks, limit = 5) {
  const q = String(text || '').trim().toLowerCase();
  if (!q) return [];
  const words = q.split(/\s+/).filter(Boolean);
  const pages = new Map();
  const now = Date.now();
  for (const h of history) {
    if (!/^https?:/i.test(h.url)) continue;
    const p = pages.get(h.url) || { url: h.url, title: h.title || h.url, visits: 0, last: 0, bookmark: false };
    p.visits += 1;
    if (h.time > p.last) { p.last = h.time; if (h.title) p.title = h.title; }
    pages.set(h.url, p);
  }
  for (const b of bookmarks) {
    if (!/^https?:/i.test(b.url)) continue;
    const p = pages.get(b.url) || { url: b.url, title: b.title || b.url, visits: 0, last: 0, bookmark: false };
    p.bookmark = true;
    if (b.title) p.title = b.title;
    pages.set(b.url, p);
  }
  const scored = [];
  for (const p of pages.values()) {
    const hay = `${p.title} ${strip(p.url)}`.toLowerCase();
    if (!words.every((w) => hay.includes(w))) continue;
    const bare = strip(p.url).toLowerCase();
    let score = Math.log2(1 + p.visits) * 10;
    if (p.last) score += Math.max(0, 20 - (now - p.last) / 86400000); // recent days
    if (p.bookmark) score += 15;
    if (bare.startsWith(q)) score += 60;
    else if (hostOf(p.url).split('.').some((part) => part.startsWith(q))) score += 30;
    if (p.title.toLowerCase().startsWith(q)) score += 20;
    if (bare.split('/').length <= 1) score += 8; // a site's front page
    scored.push({ ...p, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((p) => ({
    type: p.bookmark ? 'bookmark' : 'history', title: p.title, url: p.url, value: p.url, fill: strip(p.url),
  }));
}

// Inline completion: the host of the best match, when it starts with what
// was typed (typing "fac" completes to "facebook.com").
function inlineCompletion(text, matches) {
  const q = String(text || '').trim().toLowerCase();
  if (!q || /\s/.test(q) || q.length < 2) return '';
  for (const m of matches) {
    const host = hostOf(m.url);
    if (host.startsWith(q) && host !== q) return host;
    const bare = strip(m.url).toLowerCase();
    if (bare.startsWith(q) && bare !== q && !bare.includes('?')) return strip(m.url);
  }
  return '';
}

function typedItem(text, engineName) {
  const t = String(text || '').trim();
  if (!t) return null;
  return looksLikeAddress(t)
    ? { type: 'url', title: t, url: '', value: t, fill: t }
    : { type: 'search', title: t, url: '', value: t, fill: t, engine: engineName };
}

function build(text, history, bookmarks, engineName) {
  const local = localMatches(text, history, bookmarks);
  const typed = typedItem(text, engineName);
  const items = typed ? [typed] : [];
  for (const m of local) if (!typed || strip(m.url) !== strip(typed.value)) items.push(m);
  return { items: items.slice(0, 6), inline: inlineCompletion(text, local) };
}

// OpenSearch suggestion JSON: ["query", ["one", "two", ...], ...]
function parseRemote(text, json, limit = 5) {
  if (!Array.isArray(json) || !Array.isArray(json[1])) return [];
  const t = String(text).trim().toLowerCase();
  const out = [];
  for (const s of json[1]) {
    const q = typeof s === 'string' ? s : (s && typeof s.q === 'string' ? s.q : '');
    if (!q || q.toLowerCase() === t || q.length > 200 || out.some((o) => o.value === q)) continue;
    out.push({ type: 'search', title: q, url: '', value: q, fill: q, remote: true });
    if (out.length >= limit) break;
  }
  return out;
}

module.exports = { localMatches, inlineCompletion, typedItem, build, parseRemote };
