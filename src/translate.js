'use strict';
// Page translation with the person's own AI. The page's text pieces are
// collected in an isolated world (the page's scripts can't see it), sent to
// the AI in batches, and written back; "Show original" puts them back.

const WORLD = 1001;

// Runs in the page's isolated world. Collects visible text pieces in order.
const COLLECT = `(() => {
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'SVG', 'MATH', 'KBD', 'SAMP', 'TEMPLATE']);
  const st = window.__yardTr || (window.__yardTr = { nodes: [], original: new Map() });
  st.nodes = [];
  const walker = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      const t = n.nodeValue;
      if (!t || t.trim().length < 2 || !/\\p{L}/u.test(t)) return NodeFilter.FILTER_REJECT;
      for (let p = n.parentElement; p; p = p.parentElement) {
        if (SKIP.has(p.tagName) || p.isContentEditable || p.getAttribute('translate') === 'no' || p.classList.contains('notranslate')) return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  const out = [];
  let total = 0;
  for (let n = walker.nextNode(); n && out.length < 1500 && total < 120000; n = walker.nextNode()) {
    const text = st.original.has(n) ? st.original.get(n) : n.nodeValue;
    st.nodes.push(n);
    out.push(text.trim().slice(0, 2000));
    total += text.length;
  }
  return { items: out, title: document.title };
})()`;

const applyScript = (start, items) => `(() => {
  const st = window.__yardTr;
  if (!st) return 0;
  const items = ${JSON.stringify(items)};
  let n = 0;
  items.forEach((t, i) => {
    const node = st.nodes[${Number(start)} + i];
    if (!node || typeof t !== 'string' || !t) return;
    if (!st.original.has(node)) st.original.set(node, node.nodeValue);
    const orig = st.original.get(node);
    const lead = orig.match(/^\\s*/)[0];
    const trail = orig.match(/\\s*$/)[0];
    node.nodeValue = lead + t + trail;
    n += 1;
  });
  return n;
})()`;

const RESTORE = `(() => {
  const st = window.__yardTr;
  if (!st) return 0;
  let n = 0;
  for (const [node, text] of st.original) { node.nodeValue = text; n += 1; }
  st.original.clear();
  return n;
})()`;

const LANG = `(document.documentElement.lang || (document.querySelector('meta[http-equiv="content-language" i]') || {}).content || '').toLowerCase().split(/[-_,]/)[0].trim()`;

// Batches of about 60 pieces / 5000 characters.
function batches(items, maxItems = 60, maxChars = 5000) {
  const out = [];
  let cur = { start: 0, items: [] };
  let chars = 0;
  items.forEach((t, i) => {
    if (cur.items.length && (cur.items.length >= maxItems || chars + t.length > maxChars)) {
      out.push(cur);
      cur = { start: i, items: [] };
      chars = 0;
    }
    cur.items.push(t);
    chars += t.length;
  });
  if (cur.items.length) out.push(cur);
  return out;
}

function prompt(target) {
  return [
    `You translate pieces of a web page into ${target}.`,
    'You receive a JSON array of strings. Reply with only a JSON array of the same length, in the same order, each item translated.',
    'Keep names, brand names, numbers, prices, dates, addresses, email addresses and web addresses as they are.',
    'If an item is already in the target language, return it unchanged. Never add notes or explanations.',
  ].join('\n');
}

// The JSON array in the AI's reply, if it has exactly n strings.
function parseReply(text, n) {
  const s = String(text || '');
  const a = s.indexOf('[');
  const b = s.lastIndexOf(']');
  if (a < 0 || b < a) return null;
  try {
    const arr = JSON.parse(s.slice(a, b + 1));
    if (!Array.isArray(arr) || arr.length !== n) return null;
    return arr.map((x) => (typeof x === 'string' ? x : String(x == null ? '' : x)));
  } catch (_) { return null; }
}

function languageName(code, inLang = 'en') {
  if (!code) return '';
  try { return new Intl.DisplayNames([inLang], { type: 'language' }).of(code) || code; } catch (_) { return code; }
}

module.exports = { WORLD, COLLECT, RESTORE, LANG, applyScript, batches, prompt, parseReply, languageName };
