'use strict';

const list = document.getElementById('list');
const empty = document.getElementById('empty');

function when(ms) {
  return new Date(ms).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

function render(items) {
  list.textContent = '';
  const rows = items.filter((item) => /^https?:\/\//i.test(item.url));
  empty.hidden = rows.length > 0;
  list.hidden = rows.length === 0;
  for (const item of rows) {
    const li = document.createElement('li');
    const box = document.createElement('div');
    box.className = 'grow';
    const a = document.createElement('a');
    a.href = item.url;
    a.textContent = item.title || item.url;
    const meta = document.createElement('span');
    meta.className = 'meta';
    meta.textContent = `${when(item.time)}  ·  ${item.url}`;
    box.append(a, meta);
    li.appendChild(box);
    list.appendChild(li);
  }
}

document.getElementById('clear').addEventListener('click', async () => {
  await window.yard.clearHistory();
  render([]);
});

function refresh() {
  window.yard.getHistory().then((items) => render(items || []));
}
refresh();
window.addEventListener('focus', refresh);
