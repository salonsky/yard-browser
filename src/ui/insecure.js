'use strict';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const url = params.get('u') || '';
const kind = params.get('k');
let host = url;
try { host = new URL(url).host; } catch (_) { /* keep text */ }
$('host').textContent = host;

if (kind && kind.startsWith('net-')) {
  const why = kind.slice(4);
  const [title, text, fine] = {
    offline: ['You’re not connected to the internet', 'Check your Wi-Fi, cable or data. This page opens by itself when you’re back online.', ''],
    notfound: ['Yard can’t find this site', 'Check the address for a typing mistake. If it’s right, the site may be down, or your internet may be having trouble.', ''],
    slow: ['This site is taking too long to answer', 'The site may be busy, or your connection may be slow right now.', ''],
    down: ['This site isn’t answering', 'The site may be down for the moment. Your own internet is probably fine.', ''],
    dropped: ['The connection was cut off', 'The site or your internet dropped the connection part-way.', ''],
    loop: ['This site keeps sending you in circles', 'It keeps forwarding from one address to another. Menu › Reset this site often fixes it.', ''],
    blocked: ['This page was blocked', 'An extension or your computer’s settings stopped it from opening.', ''],
    crash: ['This page keeps crashing', 'Something on the page isn’t working. Trying again, or closing a few other tabs, may help.', ''],
  }[why] || ['Yard couldn’t open this page', 'Try again in a moment.', ''];
  document.documentElement.classList.add('net');
  document.title = title;
  $('title').textContent = title;
  $('text').textContent = text;
  $('fine').textContent = fine;
  $('back').textContent = 'Try again';
  $('back').onclick = () => window.yard.reload();
  $('go').textContent = 'Go back';
  $('go').hidden = false;
  $('go').onclick = () => window.yard.back();
  if (why === 'offline') window.addEventListener('online', () => window.yard.reload());
} else if (kind && kind.startsWith('school-')) {
  const why = kind.slice(7);
  document.documentElement.classList.add('work');
  document.title = 'Blocked by your school';
  $('title').textContent = why === 'notallowed' ? 'This site isn’t on your school’s list' : 'Your school has blocked this site';
  $('text').textContent = {
    adult: 'This site is for adults only, so it is blocked on school computers.',
    gambling: 'Gambling sites are blocked on school computers.',
    school: 'Your school has chosen to block this site on its computers.',
    notallowed: 'On this computer, only the sites your school has chosen will open.',
  }[why] || 'Your school has blocked this site.';
  $('fine').textContent = 'If you need it for schoolwork, ask your teacher.';
  $('back').textContent = 'Go back';
  $('go').hidden = true;
} else if (kind === 'work') {
  document.documentElement.classList.add('work');
  document.title = 'Not a work site';
  $('title').textContent = 'Work mode is on';
  $('text').textContent = 'This computer is set up for the business’s own websites only, and this one isn’t on the list.';
  $('fine').textContent = 'Ask the owner if you need it. They can add it, or turn work mode off with their PIN, in Settings.';
  $('back').textContent = 'Go back';
  $('go').hidden = true;
} else if (kind === 'danger') {
  document.documentElement.classList.add('danger');
  document.title = 'Dangerous site';
  $('title').textContent = 'Yard stopped a dangerous site';
  $('text').textContent = 'This site is on a list of sites known for fake log-in pages, scams or harmful downloads. It may try to steal your passwords, bank or card details, or put harmful software on your computer.';
  $('fine').textContent = 'If you opened this from a message or email, don’t trust that message. Banks never ask for your password by text or WhatsApp.';
  $('back').textContent = 'Back to safety';
  $('go').textContent = 'Open it anyway (not recommended)';
  $('go').hidden = false;
} else if (kind === 'cert') {
  $('title').textContent = 'Your connection to this site isn’t private';
  $('text').textContent = 'The site’s security certificate isn’t valid, so someone could be pretending to be this site or reading what you send. Yard has stopped the page from loading.';
  $('fine').textContent = 'If this is a site you trust, it may be misconfigured; try again later. Never enter passwords or card details on a site that shows this.';
} else if (kind === 'slow-https') {
  document.title = 'Not answering';
  $('title').textContent = 'This site isn’t answering securely';
  $('text').textContent = 'Yard waited 20 seconds for a secure connection. The site may only work without encryption, or your internet may be slow right now. Reload to try again.';
  $('fine').textContent = 'If you continue without encryption, don’t enter passwords, card numbers or personal details.';
  $('go').hidden = !/^http:\/\//i.test(url);
} else {
  $('text').textContent = 'Yard tried to open this site securely, but it only works without encryption. Anyone on your network could see or change what you send and receive.';
  $('fine').textContent = 'Fine for reading. Don’t enter passwords, card numbers or personal details. You can turn HTTPS-only mode off in Settings.';
  $('go').hidden = !/^http:\/\//i.test(url);
}

if (!(kind && kind.startsWith('net-'))) {
  $('back').addEventListener('click', () => {
    if (history.length > 1) window.yard.back(); else window.yard.openPage('home');
  });
  $('go').addEventListener('click', () => (kind === 'danger' ? window.yard.continueDanger(url) : window.yard.continueInsecure(url)));
}
