'use strict';

// Yard screenshots: the small pieces that don't need Electron, so they can be tested.

// Chromium can't make a picture taller than this (in real pixels).
const MAX_PIXELS_TALL = 16000;
const MAX_PIXELS_WIDE = 8000;

// The part of a page to capture for "Whole page": all of it, unless it's
// taller than a picture can be, in which case the top part.
function fullClip(size, scale = 1) {
  const w = Math.max(1, Math.ceil(Number(size && size.width) || 0));
  const h = Math.max(1, Math.ceil(Number(size && size.height) || 0));
  const s = Math.min(2, Math.max(1, Number(scale) || 1));
  const width = Math.min(w, Math.floor(MAX_PIXELS_WIDE / s));
  const height = Math.min(h, Math.floor(MAX_PIXELS_TALL / s));
  return { x: 0, y: 0, width, height, scale: s, cut: height < h };
}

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

module.exports = { fullClip, fileName, typedMode, MAX_PIXELS_TALL };
