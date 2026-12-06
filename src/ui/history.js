'use strict';

const list = document.getElementById('list');
const empty = document.getElementById('empty');

function when(ms) {
  return new Date(ms).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

function render(items) {
  list.textContent = '';
  empty.hidden = items.length > 0;
  for (const item of items) {
    if (!/^https?:\/\//i.test(item.url)) continue;
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = item.url;
    const title = document.createElement('span');
    title.className = 'title';
    title.textContent = item.title || item.url;
    const meta = document.createElement('span');
    meta.className = 'meta';
    meta.textContent = `${when(item.time)}  ·  ${item.url}`;
    a.append(title, meta);
    li.appendChild(a);
    list.appendChild(li);
  }
}

document.getElementById('clear').addEventListener('click', async () => {
  await window.yard.clearHistory();
  render([]);
});

window.yard.getHistory().then((items) => render(items || []));
