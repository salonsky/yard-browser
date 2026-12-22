'use strict';

// Yard screenshots: the small pieces that don't need Electron, so they can be tested.

// The tallest picture Yard makes (real pixels). The editor's canvas stops at 32,767.
const MAX_PIXELS_TALL = 30000;
const MAX_PIXELS_WIDE = 8000;
// One capture this tall at a time (page pixels), stacked afterwards: the graphics
// card can't draw taller than 16,384. A multiple of 4 stays whole at 125%, 150%, 175%.
const TILE = 4000;

// How to capture "Whole page". `density` is real pixels per page pixel. A page too
// tall at full sharpness is taken at normal sharpness before anything is cut off.
function fullPlan(size, density = 1) {
  const w = Math.max(1, Math.ceil(Number(size && size.width) || 0));
  const h = Math.max(1, Math.ceil(Number(size && size.height) || 0));
  const d = Math.max(0.25, Number(density) || 1);
  const scale = d > 1 && (h * d > MAX_PIXELS_TALL || w * d > MAX_PIXELS_WIDE) ? 1 / d : 1;
  const width = Math.min(w, Math.floor(MAX_PIXELS_WIDE / (d * scale)));
  const height = Math.min(h, Math.floor(MAX_PIXELS_TALL / (d * scale)));
  const tiles = [];
  for (let y = 0; y < height; y += TILE) tiles.push({ x: 0, y, width, height: Math.min(TILE, height - y), scale });
  return { width, height, scale, tiles, cut: height < h };
}

// Runs in the page (isolated world). Scrolls through it once so pictures that load
// as you scroll are there, then goes to the top so a sticky header sits at the top.
// If the page itself doesn't scroll but a big box in it does (WhatsApp Web, Gmail),
// it reports that box instead.
const PREPARE = `(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const root = document.scrollingElement || document.documentElement;
  const vh = window.innerHeight, vw = window.innerWidth;
  const st = { x: window.scrollX, y: window.scrollY, box: null };
  window.__yardShot = st;
  if (root.scrollHeight <= vh + 40) {
    let best = null, area = vw * vh * 0.3;
    for (const el of document.querySelectorAll('body *')) {
      if (el.scrollHeight <= el.clientHeight + 40 || el.clientHeight < 200) continue;
      const a = el.clientWidth * el.clientHeight;
      if (a <= area || !/auto|scroll|overlay/.test(getComputedStyle(el).overflowY)) continue;
      area = a; best = el;
    }
    if (best) {
      st.box = best; st.top = best.scrollTop;
      best.scrollTo({ top: 0, behavior: 'instant' });
      await sleep(200);
      const r = best.getBoundingClientRect();
      const x = Math.max(0, r.left + best.clientLeft), y = Math.max(0, r.top + best.clientTop);
      return { box: { x, y, width: Math.min(best.clientWidth, vw - x), height: Math.min(best.clientHeight, vh - y) } };
    }
    return {};
  }
  const end = Date.now() + 6000, tall = Math.min(root.scrollHeight, 30000);
  for (let y = 0; y < tall && Date.now() < end; y += Math.round(vh * 0.9)) {
    window.scrollTo({ left: 0, top: y, behavior: 'instant' });
    await sleep(60);
  }
  const waiting = () => [...document.images].some((i) => !i.complete && i.getBoundingClientRect().top + window.scrollY < tall);
  while (waiting() && Date.now() < end) await sleep(80);
  window.scrollTo({ left: 0, top: 0, behavior: 'instant' });
  await sleep(150);
  return {};
})()`;

// Moves the box to a place and says where it really stopped.
const boxTo = (top) => `(async () => {
  const b = window.__yardShot && window.__yardShot.box;
  if (!b) return null;
  b.scrollTo({ top: ${Number(top) || 0}, behavior: 'instant' });
  await new Promise((r) => setTimeout(r, 160));
  return { top: b.scrollTop, total: b.scrollHeight };
})()`;

const RESTORE = `(() => {
  const s = window.__yardShot;
  delete window.__yardShot;
  if (!s) return;
  if (s.box) s.box.scrollTo({ top: s.top, behavior: 'instant' });
  window.scrollTo({ left: s.x, top: s.y, behavior: 'instant' });
})()`;

// "Yard screenshot 2026-12-21 at 21.50.07 - Republic Bank.png": letters, digits,
// spaces and . _ - only, so it saves the same on every computer.
function fileName(title, now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())} at ${p(now.getHours())}.${p(now.getMinutes())}.${p(now.getSeconds())}`;
  const clean = String(title || '')
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N} ._-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
    .replace(/[ .]+$/, '');
  return `Yard screenshot ${stamp}${clean ? ` - ${clean}` : ''}.png`;
}

// Typed in the address bar: which kind of screenshot, or null.
function typedMode(q) {
  const s = String(q || '').toLowerCase().trim();
  const m = s.match(/^(?:take (?:a )?)?(screen ?shot|screen ?grab|snip|capture)(?: (.*))?$/);
  if (!m) return null;
  const rest = m[2] || '';
  if (!/^(?:(?:of|the|this|a|my|page|site|website|screen|tab|whole|full|entire|all|long|part|area|section|select|selected|bit)\s*)*$/.test(rest)) return null;
  if (/whole|full|entire|all|long/.test(rest)) return 'full';
  if (/part|area|section|select|bit/.test(rest) || m[1] === 'snip') return 'area';
  return 'visible';
}

module.exports = { fullPlan, fileName, typedMode, PREPARE, boxTo, RESTORE, MAX_PIXELS_TALL };
