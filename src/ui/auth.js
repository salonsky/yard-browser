'use strict';

const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
$('host').textContent = q.get('host') || '';
if (q.get('proxy')) $('note').textContent = 'Your network asks for this before going online.';
else if (!q.get('secure')) $('note').textContent = 'This connection isn’t encrypted. Fine for a router or camera at home; not for anything else.';
$('form').addEventListener('submit', (e) => { e.preventDefault(); window.yard.answerLogin($('user').value, $('pass').value); });
$('cancel').addEventListener('click', () => window.yard.answerLogin());
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.yard.answerLogin(); });
$('user').focus();
