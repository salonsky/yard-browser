'use strict';

const list = document.getElementById('list');
const empty = document.getElementById('empty');

function render(items) {
  list.textContent = '';
  const rows = items.filter((b) => /^https?:\/\//i.test(b.url));
  empty.hidden = rows.length > 0;
  list.hidden = rows.length === 0;
  for (const bm of rows) {
    const li = document.createElement('li');

    const box = document.createElement('div');
    box.className = 'grow';
    const a = document.createElement('a');
    a.href = bm.url;
    a.textContent = bm.title || bm.url;
    const meta = document.createElement('span');
    meta.className = 'meta';
    meta.textContent = bm.url;
    box.append(a, meta);

    const actions = document.createElement('div');
    actions.className = 'actions';
    const remove = document.createElement('button');
    remove.className = 'btn';
    remove.textContent = 'Remove';
    remove.addEventListener('click', async () => {
      await window.yard.removeBookmark(bm.url);
      refresh();
    });
    actions.appendChild(remove);

    li.append(box, actions);
    list.appendChild(li);
  }
}

function refresh() {
  window.yard.getBookmarks().then((items) => render(items || []));
}
refresh();
window.addEventListener('focus', refresh);
