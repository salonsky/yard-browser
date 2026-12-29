'use strict';

// "Dark websites" and pictures. Many shops lay a light tint over product photos,
// or blend them into a light grey card. When the engine darkens the site, the tint
// turns dark as well and hides the photo. This finds those tints and marks them;
// the style below switches the marked ones off while the site is darkened.

const CSS = `
[data-yard-pic~="flat"] { mix-blend-mode: normal !important; }
[data-yard-pic~="clear"] { background-color: transparent !important; }
[data-yard-pic~="before"]::before { background-color: transparent !important; mix-blend-mode: normal !important; }
[data-yard-pic~="after"]::after { background-color: transparent !important; mix-blend-mode: normal !important; }
`;

// Is this colour a light tint (one that gets darkened)? "rgb(…)" or "rgba(…)".
function isLightTint(color, opacity = 1, blended = false) {
  const m = String(color).match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,/\s]+([\d.]+%?))?\s*\)$/);
  if (!m) return false;
  let a = m[4] === undefined ? 1 : parseFloat(m[4]) / (/%$/.test(m[4]) ? 100 : 1);
  a *= Number(opacity);
  if (a < 0.02) return false;
  if (a > 0.95 && !blended) return false; // a solid cover: the site hides the picture itself
  return 0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3] > 140;
}

// Runs in the page's isolated world, once per page; keeps up with pictures added later.
const SCRIPT = `(() => {
  if (window.__yardPics) return;
  window.__yardPics = true;
  const isLightTint = ${isLightTint.toString()};
  // A site with its own dark design isn't darkened by the engine: leave it alone.
  if (/dark/.test(getComputedStyle(document.documentElement).colorScheme)) return;
  const BLENDS = /^(multiply|darken|color-burn)$/;
  const mark = (el, word) => {
    const had = (el.getAttribute('data-yard-pic') || '').split(' ').filter(Boolean);
    if (!had.includes(word)) el.setAttribute('data-yard-pic', [...had, word].join(' '));
  };
  const done = new WeakSet();
  const over = (el, pic) => {
    const a = el.getBoundingClientRect(), b = pic.getBoundingClientRect();
    return b.width > 0 && a.left <= b.left + b.width * 0.1 && a.right >= b.right - b.width * 0.1 && a.top <= b.top + b.height * 0.1 && a.bottom >= b.bottom - b.height * 0.1;
  };
  const look = (pic) => {
    let el = pic;
    for (let up = 0; el && el !== document.body && up < 5; up++, el = el.parentElement) {
      const s = getComputedStyle(el);
      if (BLENDS.test(s.mixBlendMode)) mark(el, 'flat');
      if (up === 0) continue;
      for (const side of ['before', 'after']) {
        const p = getComputedStyle(el, '::' + side);
        if (p.content !== 'none' && p.content !== 'normal' && /absolute|fixed/.test(p.position) && isLightTint(p.backgroundColor, p.opacity, BLENDS.test(p.mixBlendMode))) mark(el, side);
      }
      if (el.children.length > 8) continue;
      for (const c of el.children) {
        if (c.contains(pic) || c.children.length || c.textContent.trim()) continue;
        const q = getComputedStyle(c);
        if (/absolute|fixed/.test(q.position) && isLightTint(q.backgroundColor, q.opacity, BLENDS.test(q.mixBlendMode)) && over(c, pic)) { mark(c, 'clear'); mark(c, 'flat'); }
      }
    }
  };
  let timer = 0;
  const run = () => {
    timer = 0;
    const end = performance.now() + 25; // never hold the page up
    for (const pic of document.querySelectorAll('img, picture, video')) {
      if (done.has(pic)) continue;
      if (performance.now() > end) { plan(); return; }
      done.add(pic);
      look(pic);
    }
  };
  const plan = () => { if (!timer) timer = setTimeout(run, 150); };
  new MutationObserver(plan).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('load', plan);
  run();
})()`;

module.exports = { CSS, SCRIPT, isLightTint };
