'use strict';

// Yard screenshot editor. The picture is kept at full size; the marks are drawn
// onto it, so what you copy or save is exactly what you see.
const $ = (id) => document.getElementById(id);
const base = $('base');
const over = $('over');
const bctx = base.getContext('2d');
const octx = over.getContext('2d');

let img = null;          // the current picture (a canvas), after any crops
let shapes = [];         // marks on it, in order
let history = [];        // for Undo: {type:'shape'} or {type:'crop', img, shapes}
let mode = 'visible';
let tool = 'arrow';
let colour = '#E5484D';
let drag = null;         // the mark being drawn
let lastBox = null;      // the part of the top layer to clear next time
let note = null;         // the text box being typed in
let info = {};

const HINTS = {
  visible: 'Mark it up, then Save and copy.',
  full: 'The whole page, top to bottom. Scroll to see all of it.',
  area: 'Drag over the part you want.',
};

const lineW = () => Math.max(3, Math.round(img.width / 320));
const fontPx = () => Math.max(20, Math.round(img.width / 42));

// ---------------------------------------------------------------- loading

function load(p) {
  if (!p || !p.src) return;
  info = p;
  document.documentElement.dataset.theme = p.dark ? 'dark' : 'light';
  const pic = new Image();
  pic.onload = () => {
    const c = document.createElement('canvas');
    c.width = pic.naturalWidth;
    c.height = pic.naturalHeight;
    c.getContext('2d').drawImage(pic, 0, 0);
    img = c;
    shapes = [];
    history = [];
    setMode(p.mode, true);
    render();
    fit();
  };
  pic.src = p.src;
}

function setMode(m, fromLoad) {
  mode = m;
  for (const b of document.querySelectorAll('[data-mode]')) {
    b.classList.toggle('on', b.dataset.mode === m);
    b.setAttribute('aria-checked', String(b.dataset.mode === m));
  }
  let hint = HINTS[m] || '';
  if (fromLoad && info.box) hint = 'This site scrolls inside a box, so this is everything in that box.';
  if (fromLoad && info.cut) hint = 'This page is very long, so this is the top part of it.';
  if (fromLoad && info.fellBack) hint = 'Yard couldn’t capture the whole page here, so this is the part you can see.';
  if (fromLoad && info.editing && m === 'visible') hint = 'Mark it up, then Save and copy. It replaces the one you just saved.';
  $('hint').textContent = hint;
  setTool(m === 'area' ? 'crop' : (tool === 'crop' ? 'arrow' : tool));
}

let retaking = 0;
async function retake(m) {
  if (note) commitNote();
  if (m === mode && history.length === 0 && m !== 'area') return;
  // Show the choice straight away; the picture follows.
  const was = mode;
  const n = ++retaking;
  for (const b of document.querySelectorAll('[data-mode]')) b.classList.toggle('on', b.dataset.mode === m);
  if (m === 'full') $('hint').textContent = 'Capturing the whole page…';
  document.body.classList.add('busy');
  const p = await window.yard.shotRetake(m);
  if (n !== retaking) return;
  document.body.classList.remove('busy');
  if (!p || p.error) { if (p && p.error) toast(p.error); setMode(was); return; }
  load(p);
}

// ---------------------------------------------------------------- drawing

function render() {
  if (base.width !== img.width || base.height !== img.height) {
    base.width = img.width; base.height = img.height;
    over.width = img.width; over.height = img.height;
  }
  bctx.globalCompositeOperation = 'source-over';
  bctx.globalAlpha = 1;
  bctx.drawImage(img, 0, 0);
  for (const s of shapes) draw(bctx, s);
  octx.clearRect(0, 0, over.width, over.height);
  lastBox = null;
  $('undo').disabled = history.length === 0;
}

function norm(s) {
  const x = Math.min(s.x1, s.x2);
  const y = Math.min(s.y1, s.y2);
  return { x, y, w: Math.abs(s.x2 - s.x1), h: Math.abs(s.y2 - s.y1) };
}

function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const darkColour = (c) => ['#111111', '#3E7BFA', '#E5484D', '#30A46C'].includes(c);

function draw(ctx, s, preview) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = s.colour;
  ctx.fillStyle = s.colour;
  ctx.lineWidth = s.lw;
  const r = norm(s);
  if (s.tool === 'pen') {
    ctx.beginPath();
    s.points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    if (s.points.length === 1) ctx.lineTo(s.points[0][0] + 0.1, s.points[0][1]);
    ctx.stroke();
  } else if (s.tool === 'mark') {
    ctx.globalAlpha = 0.38;
    ctx.globalCompositeOperation = s.colour === '#FFFFFF' ? 'source-over' : 'multiply';
    ctx.fillRect(r.x, r.y, r.w, r.h);
  } else if (s.tool === 'box') {
    roundRect(ctx, r.x, r.y, r.w, r.h, s.lw * 1.5);
    ctx.stroke();
  } else if (s.tool === 'arrow') {
    const dx = s.x2 - s.x1;
    const dy = s.y2 - s.y1;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      const head = Math.min(len * 0.6, s.lw * 4.5);
      const a = Math.atan2(dy, dx);
      const bx = s.x2 - Math.cos(a) * head * 0.7;
      const by = s.y2 - Math.sin(a) * head * 0.7;
      ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(bx, by); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s.x2, s.y2);
      ctx.lineTo(s.x2 - head * Math.cos(a - 0.45), s.y2 - head * Math.sin(a - 0.45));
      ctx.lineTo(s.x2 - head * Math.cos(a + 0.45), s.y2 - head * Math.sin(a + 0.45));
      ctx.closePath();
      ctx.fill();
    }
  } else if (s.tool === 'text') {
    ctx.font = `600 ${s.size}px Inter, "Segoe UI", sans-serif`;
    ctx.textBaseline = 'top';
    ctx.lineWidth = Math.max(2, s.size / 7);
    ctx.strokeStyle = darkColour(s.colour) ? 'rgba(255,255,255,0.92)' : 'rgba(0,0,0,0.75)';
    s.text.split('\n').forEach((line, i) => {
      const y = s.y1 + i * s.size * 1.2;
      ctx.strokeText(line, s.x1, y);
      ctx.fillText(line, s.x1, y);
    });
  } else if (s.tool === 'hide') {
    if (preview) {
      ctx.setLineDash([s.lw * 2, s.lw * 1.5]);
      ctx.strokeStyle = '#888';
      ctx.lineWidth = Math.max(2, s.lw / 2);
      ctx.fillStyle = 'rgba(128,128,128,0.35)';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeRect(r.x, r.y, r.w, r.h);
    } else if (r.w >= 2 && r.h >= 2) {
      pixelate(ctx, r, Math.max(16, s.lw * 5), s.seed);
    }
  }
  ctx.restore();
}

// Big blocks, then shuffled: plain blocks can sometimes be worked back into the
// words underneath, shuffled ones can't. The seed keeps Undo from changing them.
function pixelate(ctx, r, block, seed) {
  const x = Math.round(r.x);
  const y = Math.round(r.y);
  const w = Math.round(r.w);
  const h = Math.round(r.h);
  const sw = Math.max(1, Math.ceil(w / block));
  const sh = Math.max(1, Math.ceil(h / block));
  const t = document.createElement('canvas');
  t.width = sw; t.height = sh;
  const tc = t.getContext('2d');
  tc.imageSmoothingEnabled = true;
  tc.imageSmoothingQuality = 'high';
  tc.drawImage(ctx.canvas, x, y, w, h, 0, 0, sw, sh);
  const px = tc.getImageData(0, 0, sw, sh);
  const cells = new Uint32Array(px.data.buffer);
  let n = seed || 1;
  for (let i = cells.length - 1; i > 0; i--) {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    const k = Math.floor((n / 2 ** 32) * (i + 1));
    const c = cells[i]; cells[i] = cells[k]; cells[k] = c;
  }
  tc.putImageData(px, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(t, 0, 0, sw, sh, x, y, w, h);
}

function boxOf(s) {
  const pad = s.lw * 6 + 4;
  let x1; let y1; let x2; let y2;
  if (s.tool === 'pen') {
    x1 = Math.min(...s.points.map((p) => p[0])); x2 = Math.max(...s.points.map((p) => p[0]));
    y1 = Math.min(...s.points.map((p) => p[1])); y2 = Math.max(...s.points.map((p) => p[1]));
  } else { x1 = Math.min(s.x1, s.x2); x2 = Math.max(s.x1, s.x2); y1 = Math.min(s.y1, s.y2); y2 = Math.max(s.y1, s.y2); }
  return { x: x1 - pad, y: y1 - pad, w: x2 - x1 + pad * 2, h: y2 - y1 + pad * 2 };
}

function preview(s) {
  if (lastBox) octx.clearRect(lastBox.x, lastBox.y, lastBox.w, lastBox.h);
  if (s.tool === 'crop') {
    octx.clearRect(0, 0, over.width, over.height);
    const r = norm(s);
    octx.fillStyle = 'rgba(0,0,0,0.5)';
    octx.fillRect(0, 0, over.width, over.height);
    octx.clearRect(r.x, r.y, r.w, r.h);
    octx.setLineDash([8, 6]);
    octx.lineWidth = Math.max(2, Math.round(img.width / 700));
    octx.strokeStyle = '#F0D8AC';
    octx.strokeRect(r.x, r.y, r.w, r.h);
    octx.setLineDash([]);
    lastBox = { x: 0, y: 0, w: over.width, h: over.height };
    return;
  }
  draw(octx, s, true);
  lastBox = boxOf(s);
}

// ---------------------------------------------------------------- pointer

function at(e) {
  const r = over.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(img.width, (e.clientX - r.left) * (img.width / r.width))),
    y: Math.max(0, Math.min(img.height, (e.clientY - r.top) * (img.height / r.height))),
  };
}

over.addEventListener('pointerdown', (e) => {
  if (!img || e.button !== 0) return;
  if (note) { commitNote(); return; }
  const p = at(e);
  if (tool === 'text') { openNote(p, e); return; }
  over.setPointerCapture(e.pointerId);
  drag = { tool, colour, lw: lineW(), seed: (Math.random() * 2 ** 32) >>> 0, x1: p.x, y1: p.y, x2: p.x, y2: p.y, points: [[p.x, p.y]] };
});

over.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const p = at(e);
  drag.x2 = p.x; drag.y2 = p.y;
  if (drag.tool === 'pen') drag.points.push([p.x, p.y]);
  preview(drag);
});

function endDrag() {
  if (!drag) return;
  const s = drag;
  drag = null;
  const r = norm(s);
  if (s.tool === 'crop') {
    if (r.w > 8 && r.h > 8) crop(r);
    else render();
    return;
  }
  const tiny = s.tool === 'pen' ? false : (s.tool === 'arrow' ? Math.hypot(r.w, r.h) < 6 : r.w < 4 || r.h < 4);
  if (tiny) { render(); return; }
  shapes.push(s);
  history.push({ type: 'shape' });
  if (lastBox) octx.clearRect(lastBox.x, lastBox.y, lastBox.w, lastBox.h);
  lastBox = null;
  draw(bctx, s);
  $('undo').disabled = false;
}
over.addEventListener('pointerup', endDrag);
over.addEventListener('pointercancel', endDrag);

function crop(r) {
  const c = document.createElement('canvas');
  c.width = Math.round(r.w);
  c.height = Math.round(r.h);
  c.getContext('2d').drawImage(base, Math.round(r.x), Math.round(r.y), c.width, c.height, 0, 0, c.width, c.height);
  history.push({ type: 'crop', img, shapes });
  img = c;
  shapes = [];
  render();
  fit();
  if (mode === 'area') $('hint').textContent = 'Got it. Mark it up, then Save and copy.';
  setTool('arrow');
}

function undo() {
  if (note) { closeNote(); return; }
  const last = history.pop();
  if (!last) return;
  if (last.type === 'shape') shapes.pop();
  else { img = last.img; shapes = last.shapes; }
  render();
  if (last.type === 'crop') fit();
}

// ---------------------------------------------------------------- text

function openNote(p, e) {
  const t = document.createElement('textarea');
  t.className = 'note';
  const scale = over.getBoundingClientRect().width / img.width;
  const size = fontPx();
  t.style.left = `${p.x * scale}px`;
  t.style.top = `${p.y * scale}px`;
  t.style.fontSize = `${size * scale}px`;
  t.style.color = colour;
  t.rows = 1;
  t.placeholder = 'Type here';
  t.spellcheck = true;
  note = { el: t, x: p.x, y: p.y, size, colour };
  $('wrap').appendChild(t);
  const grow = () => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; t.style.width = 'auto'; t.style.width = `${Math.max(120, t.scrollWidth + 8)}px`; };
  t.addEventListener('input', grow);
  t.addEventListener('keydown', (k) => {
    if (k.key === 'Enter' && !k.shiftKey) { k.preventDefault(); commitNote(); }
    else if (k.key === 'Escape') { k.preventDefault(); k.stopPropagation(); closeNote(); }
  });
  e.preventDefault();
  t.focus();
  setTimeout(() => { if (note && note.el === t) t.focus(); }, 0);
}

function closeNote() {
  if (!note) return;
  note.el.remove();
  note = null;
}

function commitNote() {
  if (!note) return;
  const text = note.el.value.replace(/\s+$/, '');
  const n = note;
  closeNote();
  if (!text) return;
  const s = { tool: 'text', colour: n.colour, lw: lineW(), size: n.size, x1: n.x, y1: n.y, x2: n.x, y2: n.y, text };
  shapes.push(s);
  history.push({ type: 'shape' });
  draw(bctx, s);
  $('undo').disabled = false;
}

// ---------------------------------------------------------------- layout

function fit() {
  if (!img) return;
  const stage = $('stage');
  const dpr = window.devicePixelRatio || 1;
  const availW = stage.clientWidth - 48;
  const availH = stage.clientHeight - 32;
  let s = Math.min(1 / dpr, availW / img.width);
  const tall = mode === 'full' && img.height * s > availH;
  if (!tall) s = Math.min(s, availH / img.height);
  s = Math.max(0.05, s);
  for (const c of [base, over]) { c.style.width = `${img.width * s}px`; c.style.height = `${img.height * s}px`; }
  stage.classList.toggle('middle', !tall);
  stage.scrollTop = 0;
}
window.addEventListener('resize', fit);

// ---------------------------------------------------------------- tools

function setTool(t) {
  if (note) commitNote();
  tool = t;
  for (const b of document.querySelectorAll('[data-tool]')) {
    b.classList.toggle('on', b.dataset.tool === t);
    b.setAttribute('aria-checked', String(b.dataset.tool === t));
  }
  over.classList.toggle('text', t === 'text');
}

function setColour(c) {
  colour = c;
  for (const b of document.querySelectorAll('[data-colour]')) {
    b.classList.toggle('on', b.dataset.colour === c);
    b.setAttribute('aria-checked', String(b.dataset.colour === c));
  }
  if (note) note.el.style.color = c;
}

for (const b of document.querySelectorAll('[data-mode]')) b.addEventListener('click', () => retake(b.dataset.mode));
for (const b of document.querySelectorAll('[data-tool]')) b.addEventListener('click', () => setTool(b.dataset.tool));
for (const b of document.querySelectorAll('[data-colour]')) {
  b.style.background = b.dataset.colour;
  b.addEventListener('click', () => { setColour(b.dataset.colour); if (note) note.el.focus(); });
}
$('undo').addEventListener('click', undo);
$('close').addEventListener('click', () => window.yard.shotClose());

// ---------------------------------------------------------------- copy and save

async function bytes() {
  if (note) commitNote();
  const blob = pngOf(base);
  return new Uint8Array(await blob.arrayBuffer());
}

let toastTimer = null;
function toast(text) {
  $('toast-text').textContent = text;
  $('toast-btn').hidden = true;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3200);
}

// Save and copy: copy here (this page can put pictures on the clipboard),
// then Yard saves it to Pictures › Screenshots and closes the editor.
// canvas.toBlob waits until the page is idle, which can take 7 seconds on a
// busy computer. This does it straight away.
function pngOf(canvas) {
  const raw = atob(canvas.toDataURL('image/png').split(',')[1]);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return new Blob([out], { type: 'image/png' });
}

let finishing = false;
async function done() {
  if (!img || finishing) return;
  finishing = true;
  if (note) commitNote();
  const blob = pngOf(base);
  let copied = false;
  try { window.focus(); await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); copied = true; } catch (_) { copied = false; }
  await window.yard.shotDone(new Uint8Array(await blob.arrayBuffer()), copied);
  finishing = false;
}

$('done').addEventListener('click', done);

const KEYS = { c: 'crop', a: 'arrow', b: 'box', p: 'pen', h: 'mark', t: 'text', x: 'hide' };
document.addEventListener('keydown', (e) => {
  if (note && e.target === note.el) return;
  // Typing while the text box is open goes into it, never to the tool keys.
  if (note && !e.ctrlKey && !e.metaKey && e.key.length === 1) {
    e.preventDefault();
    note.el.focus();
    note.el.value += e.key;
    note.el.dispatchEvent(new Event('input'));
    return;
  }
  const ctrl = e.ctrlKey || e.metaKey;
  if (e.key === 'Escape') { e.preventDefault(); window.yard.shotClose(); }
  else if (ctrl && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
  else if ((ctrl && ['c', 's'].includes(e.key.toLowerCase())) || (e.key === 'Enter' && !ctrl)) { e.preventDefault(); done(); }
  else if (!ctrl && !e.altKey && KEYS[e.key.toLowerCase()]) setTool(KEYS[e.key.toLowerCase()]);
});

setColour(colour);
window.yard.shotGet().then(load);
window.yard.onShotNew(() => window.yard.shotGet().then(load));
window.focus();
