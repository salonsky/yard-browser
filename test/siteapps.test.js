'use strict';
const test = require('node:test');
const assert = require('node:assert');
const s = require('../src/siteapps');

test('reads the app address from the command line, https only', () => {
  assert.strictEqual(s.appUrlFromArgs(['yard.exe', '--yard-app=https://web.whatsapp.com/']), 'https://web.whatsapp.com/');
  assert.strictEqual(s.appUrlFromArgs(['yard.exe', '--yard-app="https://mail.google.com/"']), 'https://mail.google.com/');
  assert.strictEqual(s.appUrlFromArgs(['yard.exe', '--yard-app=file:///c:/x']), '');
  assert.strictEqual(s.appUrlFromArgs(['yard.exe', 'https://x.com']), '');
});

test('names and file names', () => {
  assert.strictEqual(s.appName('Inbox (3) - Gmail', 'mail.google.com'), 'Gmail');
  assert.strictEqual(s.appName('(2) WhatsApp', 'web.whatsapp.com'), 'WhatsApp');
  assert.strictEqual(s.appName('', 'www.aismartbooking.com'), 'Aismartbooking');
  assert.strictEqual(s.fileName('A/B: C?'), 'A B C');
  assert.strictEqual(s.fileName('...'), 'Website');
  assert.strictEqual(s.appId('web.whatsapp.com'), 'com.yardbrowser.app.web-whatsapp-com');
});

test('makes a Windows icon from a PNG', () => {
  const png = Buffer.alloc(40);
  png.writeUInt32BE(32, 16); png.writeUInt32BE(32, 20);
  const ico = s.icoFromPng(png);
  assert.strictEqual(ico.length, 62);
  assert.strictEqual(ico.readUInt16LE(2), 1);
  assert.strictEqual(ico.readUInt8(6), 32);
  assert.strictEqual(ico.readUInt32LE(18), 22);
});

test('same site check for links inside an app', () => {
  assert.ok(s.sameSite('https://mail.google.com/a', 'https://accounts.google.com/b'));
  assert.ok(s.sameSite('https://www.republictt.com/', 'https://online.republictt.com/'));
  assert.ok(!s.sameSite('https://web.whatsapp.com/', 'https://facebook.com/'));
  assert.ok(!s.sameSite('https://a.co.tt/', 'https://b.co.tt/'));
});

test('Linux menu entry quotes the address', () => {
  const e = s.desktopEntry({ name: 'Gmail', exec: '/opt/Yard/yard', url: 'https://mail.google.com/', icon: '/x/gmail.png', id: 'com.yardbrowser.app.gmail' });
  assert.match(e, /Exec="\/opt\/Yard\/yard" "--yard-app=https:\/\/mail.google.com\/"/);
});
