'use strict';
// Yard's own popup listing saved addresses under an address field. The page
// only receives an address after one is picked here.
const list = document.getElementById('list');
const PIN = 'M12 21s-7-6.1-7-11.5a7 7 0 0 1 14 0C19 14.9 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z';

window.yard.onAddressList(({ items }) => {
  list.textContent = '';
  for (const item of items) {
    const li = document.createElement('li');
    li.setAttribute('role', 'option');
    li.innerHTML = `<svg viewBox="0 0 24 24"><path d="${PIN}"/></svg><div class="txt"><div class="t"></div><div class="s"></div></div>`;
    li.querySelector('.t').textContent = item.title;
    li.querySelector('.s').textContent = item.sub;
    li.addEventListener('mousedown', (e) => { e.preventDefault(); window.yard.pickAddress(item.id); });
    list.appendChild(li);
  }
});
document.getElementById('manage').addEventListener('mousedown', (e) => { e.preventDefault(); window.yard.pickAddress('manage'); });
