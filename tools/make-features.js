'use strict';
// Makes yardbrowser.com/features (site/features.html) from src/features.json,
// the same list the app's "What Yard can do" page reads, with the website's
// own header and footer (taken from site/privacy.html).
// Run: node tools/make-features.js   (test/features.test.js checks it was run)
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const ON = { computer: 'Computer', android: 'Android' };

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function longDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${d} ${months[m - 1]} ${y}`;
}

function build() {
  const f = JSON.parse(fs.readFileSync(path.join(root, 'src', 'features.json'), 'utf8'));
  const shell = fs.readFileSync(path.join(root, 'site', 'privacy.html'), 'utf8');
  const head = shell.slice(0, shell.indexOf('<main'))
    .replace(/<title>[^<]*<\/title>/, '<title>What Yard can do · Yard Browser</title>')
    .replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="Everything Yard Browser can do on your computer and your Android phone, and what changed in each version.">');
  const foot = shell.slice(shell.indexOf('</main>') + '</main>'.length);
  const count = f.groups.reduce((n, g) => n + g.items.length, 0);
  const out = [];
  out.push(head.trimEnd());
  out.push('');
  out.push('  <main class="promise features-page">');
  out.push('    <section class="section">');
  out.push('      <p class="eyebrow">What Yard can do</p>');
  out.push('      <h2>Everything in Yard, in one place.</h2>');
  out.push(`      <p class="lead">${count} things Yard does for you on your computer and your Android phone, with where to find each one. This page grows with every new version.</p>`);
  out.push(`      <p class="note">Up to date for Yard ${esc(f.version)} · ${longDate(f.updated)}</p>`);
  out.push('    </section>');
  out.push('');
  out.push('    <section class="section prose" id="new">');
  out.push('      <h3>What\'s new</h3>');
  out.push('      <ul class="facts">');
  for (const r of f.whatsNew) {
    for (const item of r.items) out.push(`        <li><b>${esc(r.version)}</b> <span class="when">${longDate(r.date)}</span> ${esc(item)}</li>`);
  }
  out.push('      </ul>');
  out.push('    </section>');
  for (const g of f.groups) {
    out.push('');
    out.push(`    <section class="section prose" id="${esc(g.id)}">`);
    out.push(`      <h3>${esc(g.title)}</h3>`);
    out.push('      <ul class="facts feats">');
    for (const it of g.items) {
      const tags = it.on.map((o) => `<span class="tag">${ON[o] || esc(o)}</span>`).join('');
      const since = it.since === f.whatsNew[0].version || (it.since && f.whatsNew.slice(0, 2).some((r) => r.version === it.since)) ? '<span class="tag new">New</span>' : '';
      out.push(`        <li><b>${esc(it.name)}</b>${since}${tags}<br>${esc(it.what)}<span class="how">${esc(it.how)}</span></li>`);
    }
    out.push('      </ul>');
    out.push('    </section>');
  }
  out.push('  </main>');
  out.push(foot.replace(/^\n?/, ''));
  return out.join('\n');
}

module.exports = { build };
if (require.main === module) {
  const file = path.join(root, 'site', 'features.html');
  fs.writeFileSync(file, build());
  console.log('wrote', path.relative(process.cwd(), file));
}
