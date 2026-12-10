'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { parse } = require('../src/peek');

test('reads a page preview from its HTML', () => {
  const html = `<html><head><title>Old title</title>
    <meta property="og:title" content="Wahl Magic Clip &amp; review">
    <meta name="description" content="The barber&#39;s favourite cordless clipper.">
    <meta property="og:image" content="/img/clip.jpg"><meta property="og:site_name" content="Barber Supply TT">
    </head><body><nav><p>Menu menu menu menu menu menu menu menu menu menu menu menu menu menu</p></nav>
    <p>The Magic Clip is the clipper most barbers in Trinidad reach for when they need a clean fade.</p>
    <script>var x = "<p>not this text, it is inside a script tag and long enough</p>"</script></body></html>`;
  const p = parse(html, 'https://shop.test/clippers/wahl');
  assert.strictEqual(p.title, 'Wahl Magic Clip & review');
  assert.strictEqual(p.desc, 'The barber\'s favourite cordless clipper.');
  assert.strictEqual(p.image, 'https://shop.test/img/clip.jpg');
  assert.strictEqual(p.site, 'Barber Supply TT');
  assert.strictEqual(p.text, 'The Magic Clip is the clipper most barbers in Trinidad reach for when they need a clean fade.');
  assert.strictEqual(parse('<meta property="og:image" content="http://x.test/a.jpg">', 'https://x.test').image, '');
});

test('reads tags written without quote marks', () => {
  const p = parse('<title>T</title><meta name=description content="Quick routine"><meta property=og:site_name content=FitTube><meta property=og:image content="https://x.test/a.jpg">', 'https://x.test/');
  assert.deepStrictEqual([p.desc, p.site, p.image], ['Quick routine', 'FitTube', 'https://x.test/a.jpg']);
});
