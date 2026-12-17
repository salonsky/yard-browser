'use strict';
// Side by Side helper layer, shown over the pages for a moment:
// - dragging the divider: follows the mouse until the button is let go;
// - dragging a tab down: shows the left and right halves of the page and puts
//   the tab on the half it is dropped on.
const q = new URLSearchParams(location.search);
const mode = q.get('mode') || 'cols';
const end = () => window.yard.splitDragEnd();
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (mode === 'drop') window.yard.splitDrop(''); else end(); } });

if (mode === 'drop') {
  const area = { x: +q.get('x') || 0, y: +q.get('y') || 0, w: +q.get('w') || innerWidth, h: +q.get('h') || innerHeight };
  const z = window.devicePixelRatio && 1; // CSS pixels match window pixels at Yard's normal size
  const box = (side) => {
    const d = document.createElement('div');
    d.className = 'zone';
    d.dataset.side = side;
    d.style.left = `${(side === 'left' ? area.x : area.x + area.w / 2 + 5) * z}px`;
    d.style.top = `${area.y * z}px`;
    d.style.width = `${(area.w / 2 - 5) * z}px`;
    d.style.height = `${area.h * z}px`;
    d.innerHTML = `<span>${side === 'left' ? '◧ Put this tab on the left' : 'Put this tab on the right ◨'}</span>`;
    document.body.appendChild(d);
    return d;
  };
  const zones = [box('left'), box('right')];
  const sideAt = (x, y) => {
    const z0 = zones.find((d) => { const r = d.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
    return z0 ? z0.dataset.side : '';
  };
  let pressed = false;
  window.addEventListener('pointermove', (e) => {
    if (e.buttons) pressed = true;
    else if (pressed) { window.yard.splitDrop(sideAt(e.clientX, e.clientY)); return; }
    const s = sideAt(e.clientX, e.clientY);
    for (const d of zones) d.classList.toggle('hot', d.dataset.side === s);
  });
  window.addEventListener('pointerup', (e) => window.yard.splitDrop(sideAt(e.clientX, e.clientY)));
} else {
  let last = 0;
  let pressed = false;
  window.addEventListener('pointermove', (e) => {
    if (e.buttons) pressed = true;
    else if (pressed) { end(); return; } // let go somewhere we didn't hear about
    const now = performance.now();
    if (now - last < 12) return;
    last = now;
    window.yard.splitDrag(e.clientX, e.clientY);
  });
  window.addEventListener('pointerup', end);
}
