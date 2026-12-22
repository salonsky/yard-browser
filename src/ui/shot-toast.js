'use strict';

// The note after a screenshot. It copies the picture itself (a Yard page can
// put pictures on the clipboard), then hands the keyboard back to the page.
const $ = (id) => document.getElementById(id);
let file = '';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The clipboard only takes a picture from a page that has the focus, which
// can arrive a moment after the note appears: try a few times.
async function copyPicture(src) {
  const blob = await (await fetch(src)).blob();
  for (let i = 0; i < 20; i++) {
    if (!document.hasFocus()) {
      window.focus();
      await Promise.race([new Promise((r) => window.addEventListener('focus', r, { once: true })), sleep(100)]);
    }
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return;
    } catch (e) {
      if (i === 19) throw e;
      await sleep(60);
    }
  }
}

window.yard.onShotToast(async (d) => {
  file = d.file || '';
  document.documentElement.dataset.theme = d.dark ? 'dark' : 'light';
  $('thumb').src = d.src;
  $('show').hidden = !file;
  let copied = !!d.copied;
  if (d.copy) {
    try { await copyPicture(d.src); copied = true; } catch (_) { copied = false; }
  }
  if (d.saved && copied) { $('title').textContent = 'Saved and copied'; $('sub').textContent = 'Paste it with Ctrl+V'; }
  else if (d.saved) { $('title').textContent = 'Saved to Pictures › Screenshots'; $('sub').textContent = 'Use Show to find it.'; }
  else if (d.private) { $('title').textContent = copied ? 'Copied, not saved' : 'Couldn’t copy it'; $('sub').textContent = 'Private tab. Use Edit to save it.'; }
  else { $('title').textContent = 'Copied'; $('sub').textContent = 'Yard couldn’t save it to Pictures, but you can paste it.'; }
  // If this page couldn't copy it, Yard tries again from the main process.
  window.yard.shotToastCopied(copied);
});

$('edit').addEventListener('click', () => window.yard.shotToastEdit());
$('show').addEventListener('click', () => { if (file) window.yard.shotShow(file); window.yard.shotToastHide(); });
$('close').addEventListener('click', () => window.yard.shotToastHide());
$('card').addEventListener('mouseenter', () => window.yard.shotToastHold(true));
$('card').addEventListener('mouseleave', () => window.yard.shotToastHold(false));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.yard.shotToastHide(); });
