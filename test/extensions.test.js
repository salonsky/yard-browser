'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Module = require('module');

// extensions.js needs Electron only inside setup(); give it a stand-in.
const orig = Module._load;
Module._load = function (req, ...rest) { return req === 'electron' ? {} : orig.call(this, req, ...rest); };
const { describePermissions } = require('../src/extensions');
Module._load = orig;

test('install question says what an extension can do', () => {
  assert.deepStrictEqual(describePermissions({ host_permissions: ['<all_urls>'], permissions: ['tabs', 'storage'] }),
    ['Read and change everything on the websites you visit', 'See the addresses and titles of your tabs']);
  assert.deepStrictEqual(describePermissions({ content_scripts: [{ matches: ['https://*.wipay.co.tt/*', 'https://mail.google.com/*'] }] }),
    ['Read and change what you see on wipay.co.tt, mail.google.com']);
  assert.deepStrictEqual(describePermissions({ permissions: ['storage'] }), []);
});
