'use strict';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const url = params.get('u') || '';
const kind = params.get('k');
let host = url;
try { host = new URL(url).host; } catch (_) { /* keep text */ }
$('host').textContent = host;

if (kind === 'cert') {
  $('title').textContent = 'Your connection to this site isn’t private';
  $('text').textContent = 'The site’s security certificate isn’t valid, so someone could be pretending to be this site or reading what you send. Yard has stopped the page from loading.';
  $('fine').textContent = 'If this is a site you trust, it may be misconfigured; try again later. Never enter passwords or card details on a site that shows this.';
} else {
  $('text').textContent = 'Yard tried to open this site securely, but it only works without encryption. Anyone on your network could see or change what you send and receive.';
  $('fine').textContent = 'Fine for reading. Don’t enter passwords, card numbers or personal details. You can turn HTTPS-only mode off in Settings.';
  $('go').hidden = !/^http:\/\//i.test(url);
}

$('back').addEventListener('click', () => {
  if (history.length > 1) window.yard.back(); else window.yard.openPage('home');
});
$('go').addEventListener('click', () => window.yard.continueInsecure(url));
