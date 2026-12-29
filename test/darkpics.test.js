'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { isLightTint, SCRIPT } = require('../src/darkpics');

test('light tints over pictures are found, other layers are left alone', () => {
  assert.ok(isLightTint('rgba(243, 244, 246, 0.5)'));
  assert.ok(isLightTint('rgb(245, 245, 245)', '0.4'));
  assert.ok(isLightTint('rgb(245, 245, 245)', '1', true)); // solid but blended
  assert.ok(!isLightTint('rgb(255, 255, 255)')); // a solid cover hides the picture on purpose
  assert.ok(!isLightTint('rgba(0, 0, 0, 0.4)')); // dark shade behind a caption
  assert.ok(!isLightTint('rgba(0, 0, 0, 0)'));
  assert.ok(!isLightTint('color(srgb 1 1 1)'));
  assert.doesNotThrow(() => new Function(SCRIPT)); // eslint-disable-line no-new-func
});
