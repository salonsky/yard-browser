'use strict';
// Site icons for bookmarks: decoding .ico files (which Electron's image
// loader can't always read) and picking the best size.

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const isPng = (b) => Buffer.isBuffer(b) && b.length > 8 && b.subarray(0, 4).equals(PNG_SIG);

// The ICO entry closest to 32 pixels. Returns { png } for PNG entries, or
// { width, height, bgra } for classic bitmap entries (32- or 24-bit).
function decodeIco(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 6 || buf.readUInt16LE(0) !== 0 || buf.readUInt16LE(2) !== 1) return null;
  const count = buf.readUInt16LE(4);
  const entries = [];
  for (let i = 0; i < count && 6 + i * 16 + 16 <= buf.length; i += 1) {
    const o = 6 + i * 16;
    const size = buf.readUInt32LE(o + 8);
    const offset = buf.readUInt32LE(o + 12);
    if (offset + size > buf.length) continue;
    entries.push({ w: buf[o] || 256, size, offset });
  }
  entries.sort((a, b) => Math.abs(a.w - 32) - Math.abs(b.w - 32) || b.w - a.w);
  for (const e of entries) {
    const data = buf.subarray(e.offset, e.offset + e.size);
    if (isPng(data)) return { png: Buffer.from(data) };
    const bmp = decodeDib(data);
    if (bmp) return bmp;
  }
  return null;
}

function decodeDib(d) {
  if (d.length < 40) return null;
  const header = d.readUInt32LE(0);
  const width = d.readInt32LE(4);
  const height = Math.abs(d.readInt32LE(8)) / 2; // XOR + AND masks
  const bpp = d.readUInt16LE(14);
  if (width <= 0 || width > 256 || height <= 0 || height > 256 || (bpp !== 32 && bpp !== 24)) return null;
  const stride = Math.ceil((width * bpp) / 32) * 4;
  const pixels = header;
  const maskStride = Math.ceil(width / 32) * 4;
  const maskStart = pixels + stride * height;
  if (pixels + stride * height > d.length) return null;
  const out = Buffer.alloc(width * height * 4);
  let anyAlpha = false;
  for (let y = 0; y < height; y += 1) {
    const row = pixels + (height - 1 - y) * stride; // bottom-up
    for (let x = 0; x < width; x += 1) {
      const s = row + x * (bpp / 8);
      const t = (y * width + x) * 4;
      out[t] = d[s]; out[t + 1] = d[s + 1]; out[t + 2] = d[s + 2];
      out[t + 3] = bpp === 32 ? d[s + 3] : 255;
      if (bpp === 32 && d[s + 3]) anyAlpha = true;
    }
  }
  // Older icons keep transparency only in the AND mask.
  if ((bpp === 24 || !anyAlpha) && maskStart + maskStride * height <= d.length) {
    for (let y = 0; y < height; y += 1) {
      const row = maskStart + (height - 1 - y) * maskStride;
      for (let x = 0; x < width; x += 1) {
        const bit = (d[row + (x >> 3)] >> (7 - (x & 7))) & 1;
        out[(y * width + x) * 4 + 3] = bit ? 0 : 255;
      }
    }
  }
  return { width, height, bgra: out };
}

// The icon link in a page's HTML, preferring PNG and sizes near 32.
function iconLinkFromHtml(html, pageUrl) {
  const links = [];
  const re = /<link\b[^>]*>/gi;
  let m;
  while ((m = re.exec(String(html).slice(0, 300000)))) {
    const tag = m[0];
    const rel = (tag.match(/\brel\s*=\s*["']?([^"'>]+)/i) || [])[1] || '';
    if (!/\bicon\b/i.test(rel) || /mask-icon/i.test(rel)) continue;
    const href = (tag.match(/\bhref\s*=\s*["']([^"']+)["']/i) || tag.match(/\bhref\s*=\s*([^\s>]+)/i) || [])[1];
    if (!href || /^data:/i.test(href) || /\.svg(\?|$)/i.test(href)) continue;
    const sizes = (tag.match(/\bsizes\s*=\s*["']?(\d+)/i) || [])[1];
    let url;
    try { url = new URL(href.replace(/&amp;/g, '&'), pageUrl).href; } catch (_) { continue; }
    if (!/^https?:/i.test(url)) continue;
    const n = Number(sizes) || (/apple-touch/i.test(rel) ? 180 : 16);
    links.push({ url, score: Math.abs(n - 32) + (/apple-touch/i.test(rel) ? 40 : 0) });
  }
  links.sort((a, b) => a.score - b.score);
  return links.length ? links[0].url : null;
}

module.exports = { decodeIco, decodeDib, isPng, iconLinkFromHtml };
