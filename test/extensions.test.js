'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Module = require('module');

// extensions.js needs Electron only inside setup(); give it a stand-in.
const orig = Module._load;
Module._load = function (req, ...rest) { return req === 'electron' ? {} : orig.call(this, req, ...rest); };
const { describePermissions, chromeOnly } = require('../src/extensions');
Module._load = orig;

test('install question says what an extension can do', () => {
  assert.deepStrictEqual(describePermissions({ host_permissions: ['<all_urls>'], permissions: ['tabs', 'storage'] }),
    ['Read and change everything on the websites you visit', 'See the addresses and titles of your tabs']);
  assert.deepStrictEqual(describePermissions({ content_scripts: [{ matches: ['https://*.wipay.co.tt/*', 'https://mail.google.com/*'] }] }),
    ['Read and change what you see on wipay.co.tt, mail.google.com']);
  assert.deepStrictEqual(describePermissions({ permissions: ['storage'] }), []);
});

test('extensions that need parts of Chrome Yard lacks are spotted', () => {
  // Like Claude in Chrome: a side panel and a link to a desktop program.
  assert.deepStrictEqual(chromeOnly({ permissions: ['sidePanel', 'nativeMessaging', 'tabs'], side_panel: { default_path: 'p.html' } }),
    ['Chrome’s side panel', 'a program on your computer that only talks to Google Chrome']);
  assert.deepStrictEqual(chromeOnly({ side_panel: { default_path: 'p.html' } }), ['Chrome’s side panel']);
  assert.deepStrictEqual(chromeOnly({ oauth2: { client_id: 'x' } }), ['signing in with the Google account in Chrome']);
  // Ordinary extensions (ad blockers, dark mode, password managers) are fine.
  assert.deepStrictEqual(chromeOnly({ permissions: ['storage', 'tabs', 'contextMenus'], host_permissions: ['<all_urls>'] }), []);
  // Asking for sign-in only if the person chooses it is fine too.
  assert.deepStrictEqual(chromeOnly({ optional_permissions: ['identity'] }), []);
});
