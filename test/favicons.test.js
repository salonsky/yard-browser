'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { decodeIco, iconLinkFromHtml } = require('../src/favicons');

function ico(entries) {
  const head = Buffer.alloc(6 + entries.length * 16);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(entries.length, 4);
  let offset = head.length;
  entries.forEach((e, i) => {
    const o = 6 + i * 16;
    head[o] = e.w; head[o + 1] = e.w;
    head.writeUInt32LE(e.data.length, o + 8); head.writeUInt32LE(offset, o + 12);
    offset += e.data.length;
  });
  return Buffer.concat([head, ...entries.map((e) => e.data)]);
}
function dib32(w, color) {
  const h = Buffer.alloc(40);
  h.writeUInt32LE(40, 0); h.writeInt32LE(w, 4); h.writeInt32LE(w * 2, 8); h.writeUInt16LE(1, 12); h.writeUInt16LE(32, 14);
  const px = Buffer.alloc(w * w * 4);
  for (let i = 0; i < w * w; i += 1) { px[i * 4] = color[2]; px[i * 4 + 1] = color[1]; px[i * 4 + 2] = color[0]; px[i * 4 + 3] = 255; }
  return Buffer.concat([h, px, Buffer.alloc(Math.ceil(w / 32) * 4 * w)]);
}

test('decodes the ico entry nearest 32px', () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), Buffer.alloc(20)]);
  const r = decodeIco(ico([{ w: 16, data: dib32(16, [255, 0, 0]) }, { w: 32, data: png }]));
  assert.ok(r.png && r.png.equals(png));
  const b = decodeIco(ico([{ w: 16, data: dib32(16, [10, 20, 30]) }]));
  assert.strictEqual(b.width, 16);
  assert.deepStrictEqual([...b.bgra.subarray(0, 4)], [30, 20, 10, 255]);
  assert.strictEqual(decodeIco(Buffer.from('not an icon')), null);
});

test('finds the icon link in a page', () => {
  const html = '<head><link rel="mask-icon" href="/m.svg"><link rel="icon" href="/favicon-16.png" sizes="16x16"><link rel="icon" type="image/png" href="/favicon-32.png" sizes="32x32"><link rel="apple-touch-icon" href="/apple.png"></head>';
  assert.strictEqual(iconLinkFromHtml(html, 'https://bank.tt/home'), 'https://bank.tt/favicon-32.png');
  assert.strictEqual(iconLinkFromHtml('<link rel="shortcut icon" href="//cdn.tt/i.ico">', 'https://x.tt/'), 'https://cdn.tt/i.ico');
  assert.strictEqual(iconLinkFromHtml('<p>none</p>', 'https://x.tt/'), null);
});
