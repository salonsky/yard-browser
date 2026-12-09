'use strict';

const $ = (id) => document.getElementById(id);
let data = { available: true, entries: [], never: [] };
const shown = new Map(); // id -> revealed password

const hostOf = (origin) => { try { return new URL(origin).host; } catch (_) { return origin; } };

function button(label, onClick) {
  const b = document.createElement('button');
  b.className = 'btn';
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

function render() {
  $('unavailable').hidden = data.available;
  const q = $('search').value.trim().toLowerCase();
  const rows = data.entries.filter((e) => !q || e.origin.toLowerCase().includes(q) || e.username.toLowerCase().includes(q));
  $('empty').hidden = data.entries.length > 0;
  $('search').hidden = data.entries.length < 6;
  const list = $('list');
  list.textContent = '';
  list.hidden = rows.length === 0;
  for (const e of rows) {
    const li = document.createElement('li');
    const box = document.createElement('div');
    box.className = 'grow';
    const a = document.createElement('a');
    a.href = e.origin;
    a.textContent = hostOf(e.origin);
    const meta = document.createElement('span');
    meta.className = 'meta';
    meta.textContent = e.username || '(no username)';
    box.append(a, meta);

    const secret = document.createElement('span');
    secret.className = 'secret';
    secret.textContent = shown.has(e.id) ? shown.get(e.id) : '••••••••';

    const actions = document.createElement('div');
    actions.className = 'actions';
    const eye = button(shown.has(e.id) ? 'Hide' : 'Show', async () => {
      if (shown.has(e.id)) shown.delete(e.id);
      else {
        const value = await window.yard.revealPassword(e.id);
        if (value != null) {
          shown.set(e.id, value);
          setTimeout(() => { shown.delete(e.id); render(); }, 30000);
        }
      }
      render();
    });
    const copy = button('Copy', async () => {
      const ok = await window.yard.copyPassword(e.id);
      copy.textContent = ok ? 'Copied' : 'Failed';
      setTimeout(() => { copy.textContent = 'Copy'; }, 1500);
    });
    const remove = button('Remove', async () => {
      if (remove.dataset.armed) {
        await window.yard.removePassword(e.id);
        refresh();
      } else {
        remove.dataset.armed = '1';
        remove.textContent = 'Sure?';
        setTimeout(() => { delete remove.dataset.armed; remove.textContent = 'Remove'; }, 3000);
      }
    });
    actions.append(eye, copy, remove);
    li.append(box, secret, actions);
    list.appendChild(li);
  }

  $('never-box').hidden = data.never.length === 0;
  const never = $('never');
  never.textContent = '';
  for (const origin of data.never) {
    const li = document.createElement('li');
    const box = document.createElement('div');
    box.className = 'grow';
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = hostOf(origin);
    box.appendChild(name);
    const actions = document.createElement('div');
    actions.className = 'actions';
    actions.appendChild(button('Remove', async () => { await window.yard.removeNever(origin); refresh(); }));
    li.append(box, actions);
    never.appendChild(li);
  }
}

async function refresh() {
  data = (await window.yard.getPasswords()) || data;
  render();
}

$('search').addEventListener('input', render);
$('import').addEventListener('click', () => window.yard.openPage('import'));
window.addEventListener('focus', refresh);
refresh();
document.getElementById('addresses').addEventListener('click', () => window.yard.openPage('addresses'));
