'use strict';
const $ = (id) => document.getElementById(id);

async function load() {
  const r = (await window.yard.getExtensions()) || { available: false, list: [] };
  const state = await window.yard.getState();
  const locked = !!(state && state.workMode);
  $('locked').hidden = !locked;
  $('store').disabled = locked || !r.available;
  $('unavailable').hidden = r.available;
  $('empty').hidden = !r.available || r.list.length > 0;
  const list = $('list');
  list.hidden = !r.list.length;
  list.replaceChildren(...r.list.map((x) => {
    const row = document.createElement('div');
    row.className = 'row ext-row';
    const icon = document.createElement('img');
    icon.className = 'ext-icon';
    icon.alt = '';
    icon.src = `crx://extension-icon/${x.id}/32/2?partition=_self`;
    icon.onerror = () => { icon.replaceWith(Object.assign(document.createElement('span'), { className: 'ext-icon letter', textContent: x.name.charAt(0) })); };
    const text = document.createElement('div');
    text.className = 'grow';
    const name = document.createElement('div');
    name.className = 'label';
    name.textContent = x.name;
    const ver = document.createElement('span');
    ver.className = 'ver';
    ver.textContent = ` ${x.version}`;
    name.appendChild(ver);
    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.textContent = x.description;
    text.append(name, hint);
    if (x.chromeOnly && x.chromeOnly.length) {
      // It installed, but it relies on parts of Chrome that Yard doesn't have.
      const warn = document.createElement('div');
      warn.className = 'hint bad';
      warn.textContent = `Needs Google Chrome: it uses ${x.chromeOnly.join(', ')}. Its button may do nothing in Yard.`;
      text.appendChild(warn);
    }
    const buttons = document.createElement('div');
    buttons.className = 'ext-buttons';
    if (x.options) {
      const o = document.createElement('button');
      o.className = 'btn';
      o.textContent = 'Options';
      o.addEventListener('click', () => window.yard.extensionOptions(x.id));
      buttons.appendChild(o);
    }
    const rm = document.createElement('button');
    rm.className = 'btn';
    rm.textContent = 'Remove';
    rm.disabled = locked;
    rm.addEventListener('click', async () => {
      if (rm.dataset.sure !== '1') { rm.dataset.sure = '1'; rm.textContent = 'Remove it?'; return; }
      rm.disabled = true;
      await window.yard.removeExtension(x.id);
      load();
    });
    buttons.appendChild(rm);
    row.append(icon, text, buttons);
    return row;
  }));
}

$('store').addEventListener('click', () => window.yard.openExtensionStore());
window.addEventListener('focus', load);
load();
