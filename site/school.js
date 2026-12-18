'use strict';
// yardbrowser.com/school: makes a school's yard-school.json in the browser.
// Nothing typed here leaves this page. The teacher PIN is stored only as a
// PBKDF2-SHA256 hash, which Yard checks (see src/school.js).
(() => {
  const $ = (id) => document.getElementById(id);
  const form = $('maker');
  if (!form) return;
  const lines = (t) => t.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
  const level = () => form.querySelector('input[name=level]:checked').value;

  const addLink = (name = '', url = '') => {
    const row = document.createElement('div');
    row.className = 'link-row';
    row.innerHTML = '<input class="ln" maxlength="40" placeholder="Name, e.g. Timetable"><input class="lu" placeholder="https://"><button type="button" class="x" aria-label="Remove">×</button>';
    row.querySelector('.ln').value = name;
    row.querySelector('.lu').value = url;
    row.querySelector('.x').addEventListener('click', () => row.remove());
    $('links').appendChild(row);
  };
  addLink('Google Classroom', 'https://classroom.google.com/');
  addLink();
  $('add-link').addEventListener('click', () => addLink());

  const sync = () => {
    const p = level() === 'primary';
    $('allowed-wrap').hidden = !p;
    $('ai-wrap').hidden = p;
    $('ai-primary').hidden = !p;
    $('ai-sites').hidden = !$('ai').checked;
  };
  form.addEventListener('change', sync);
  sync();

  const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
  async function pinHash(pin) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 150000 }, key, 256);
    return { salt: b64(salt), hash: b64(bits), iterations: 150000 };
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pin = $('pin').value.trim();
    if (pin && !/^\d{4,8}$/.test(pin)) { $('msg').textContent = 'The PIN must be 4 to 8 digits.'; return; }
    const p = level() === 'primary';
    const shelf = [{ name: 'Ministry of Education', url: 'https://www.moe.gov.tt/' }];
    for (const r of document.querySelectorAll('.link-row')) {
      const name = r.querySelector('.ln').value.trim();
      let url = r.querySelector('.lu').value.trim();
      if (!name || !url) continue;
      if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
      shelf.push({ name, url });
    }
    const file = {
      yardSchool: 1,
      school: $('name').value.trim(),
      level: p ? 'primary' : 'secondary',
      safeSearch: $('safe').checked,
      blockAdult: $('adult').checked,
      blockGambling: $('gambling').checked,
      blockedSites: lines($('blocked').value),
      allowedOnly: p,
      allowedSites: p ? lines($('allowed').value) : [],
      privateTabs: false,
      extensions: false,
      askYard: { enabled: !p && $('ai').checked, sites: p ? [] : [...document.querySelectorAll('#ai-sites input:checked')].map((i) => i.value) },
      shelf,
      ...(pin ? { teacherPin: await pinHash(pin) } : {}),
    };
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'yard-school.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    $('msg').textContent = 'Downloaded. Now copy it to C:\\ProgramData\\Yard\\ on each school computer (see below).';
  });
})();
