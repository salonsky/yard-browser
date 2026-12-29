'use strict';

const list = document.getElementById('list');
const empty = document.getElementById('empty');
const said = document.getElementById('said');
const BIN = /Mac/i.test(navigator.userAgent) ? 'Trash' : 'Recycle Bin';
const PC = /Mac/i.test(navigator.userAgent) ? 'Mac' : 'computer';

let sayTimer = null;
function say(text) {
  said.textContent = text;
  said.hidden = false;
  clearTimeout(sayTimer);
  sayTimer = setTimeout(() => { said.hidden = true; }, 6000);
}

async function deleteFile(d) {
  const r = await window.yard.deleteDownload(d.id);
  if (r === 'deleted') say(`“${d.name}” was moved to the ${BIN}.`);
  else if (r === 'missing') say(`“${d.name}” is no longer where it was saved.`);
  else say(`“${d.name}” couldn’t be deleted. If it’s open in another program, close it and try again.`);
  refresh();
}

function size(bytes) {
  if (!bytes || bytes < 0) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  let n = bytes;
  let i = 0;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i += 1; }
  return `${n.toFixed(n >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
}

function status(d) {
  if (d.state === 'progressing' && d.paused) return `Paused  ·  ${size(d.received)}${d.total > 0 ? ` of ${size(d.total)}` : ''}`;
  if (d.state === 'progressing') {
    return d.total > 0 ? `Downloading ${size(d.received)} of ${size(d.total)}` : `Downloading ${size(d.received)}`;
  }
  if (d.state === 'completed' && !d.exists) return 'Moved or deleted';
  if (d.state === 'completed') return `${size(d.total || d.received)}  ·  ${new Date(d.time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`;
  if (d.state === 'cancelled') return 'Cancelled';
  return 'Failed or interrupted';
}

function button(label, onClick) {
  const b = document.createElement('button');
  b.className = 'btn';
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

function render(items) {
  list.textContent = '';
  empty.hidden = items.length > 0;
  list.hidden = items.length === 0;
  for (const d of items) {
    const li = document.createElement('li');

    const box = document.createElement('div');
    box.className = 'grow';
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = d.name;
    const meta = document.createElement('span');
    meta.className = 'meta';
    meta.textContent = status(d);
    box.append(name, meta);

    if (d.state === 'progressing' && d.total > 0) {
      const bar = document.createElement('div');
      bar.className = 'bar';
      const fill = document.createElement('i');
      fill.style.width = `${Math.min(100, Math.round((d.received / d.total) * 100))}%`;
      bar.appendChild(fill);
      box.appendChild(bar);
    }

    const actions = document.createElement('div');
    actions.className = 'actions';
    if (d.state === 'completed' && d.exists) {
      const del = button('Delete', () => { del.disabled = true; deleteFile(d); });
      del.title = `Deletes the file from this ${PC} (moves it to the ${BIN})`;
      actions.append(
        button('Open', () => window.yard.openDownload(d.id)),
        button('Show in folder', () => window.yard.showDownload(d.id)),
        del,
      );
    }
    if (d.state === 'progressing') {
      const control = (what) => async () => { await window.yard.controlDownload(d.id, what); refresh(); };
      actions.append(
        d.paused ? button('Resume', control('resume')) : button('Pause', control('pause')),
        button('Cancel', control('cancel')),
      );
    } else if (d.state !== 'completed' && /^https?:/i.test(d.url || '')) {
      actions.append(button('Try again', async () => { await window.yard.controlDownload(d.id, 'retry'); refresh(); }));
    }
    if (d.state !== 'progressing') {
      const off = button('Remove from list', async () => { await window.yard.removeDownload(d.id); refresh(); });
      if (d.exists) off.title = `Takes it off this list. The file stays on your ${PC}.`;
      actions.append(off);
    }

    li.append(box, actions);
    list.appendChild(li);
  }
}

// Redrawn only when something changed, so a click is never lost to a redraw.
let shown = '';
function refresh() {
  window.yard.getDownloads().then((items) => {
    const now = JSON.stringify(items || []);
    if (now === shown) return;
    shown = now;
    render(items || []);
  });
}

document.getElementById('clear').addEventListener('click', async () => {
  await window.yard.clearDownloads();
  refresh();
});

refresh();
setInterval(refresh, 1000);
