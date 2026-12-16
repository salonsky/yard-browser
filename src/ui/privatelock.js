'use strict';
const $ = (id) => document.getElementById(id);
$('unlock').addEventListener('submit', async (e) => {
  e.preventDefault();
  const r = await window.yard.unlockPrivate($('pin').value);
  $('pin').value = '';
  $('msg').textContent = r && r.ok ? '' : ((r && r.error) || 'That PIN is not right.');
  $('pin').focus();
});
$('leave').addEventListener('click', () => window.yard.leavePrivate());
window.addEventListener('focus', () => $('pin').focus());
