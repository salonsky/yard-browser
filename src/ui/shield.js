'use strict';
// Side by Side: while the divider is dragged, this see-through layer covers the
// pages so the mouse can be followed across them. It goes away when the mouse
// button is let go (or Esc is pressed).
let last = 0;
let pressed = false;
const end = () => window.yard.splitDragEnd();
window.addEventListener('pointermove', (e) => {
  if (e.buttons) pressed = true;
  else if (pressed) { end(); return; } // let go somewhere we didn't hear about
  const now = performance.now();
  if (now - last < 12) return;
  last = now;
  window.yard.splitDrag(e.clientX);
});
window.addEventListener('pointerup', end);
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') end(); });
