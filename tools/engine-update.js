'use strict';
// Brings in the newest browser engine (Electron), for .github/workflows/engine.yml.
//   node tools/engine-update.js check   -> prints what to do, as key=value lines
//   node tools/engine-update.js apply   -> after "npm install electron@…": new Yard
//                                          version, "What's new" and the features page
// Only newer releases of the engine line Yard already uses are taken by
// themselves. A whole new line (45 -> 46) can change how things work, so that
// waits for a person.

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const parts = (v) => String(v).split('.').map(Number);
const stable = (v) => /^\d+\.\d+\.\d+$/.test(v);
function newer(a, b) {
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

// current: the engine in package-lock; all: every published version.
function decide(current, all) {
  const good = all.filter(stable);
  const top = (list) => list.reduce((best, v) => (!best || newer(v, best) ? v : best), '');
  const major = parts(current)[0];
  const same = top(good.filter((v) => parts(v)[0] === major));
  const latest = top(good);
  return {
    update: same && newer(same, current) ? same : '',
    nextLine: latest && parts(latest)[0] > major ? latest : '',
  };
}

const nextPatch = (v) => { const [a, b, c] = parts(v); return `${a}.${b}.${c + 1}`; };

function withNews(features, version, date) {
  return {
    ...features,
    version,
    updated: date,
    whatsNew: [{ version, date, items: ['Newest browser engine, with its latest security and speed fixes.'] }, ...features.whatsNew],
  };
}

function apply(date = new Date().toISOString().slice(0, 10)) {
  const pkgFile = path.join(root, 'package.json');
  const lockFile = path.join(root, 'package-lock.json');
  const featFile = path.join(root, 'src', 'features.json');
  const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
  const from = pkg.version;
  const version = nextPatch(from);
  // Small text edits, so the files keep their layout.
  const swap = (file, times) => {
    let left = times;
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(new RegExp(`"version": "${from.replace(/\./g, '\\.')}"`, 'g'), (m) => (left-- > 0 ? `"version": "${version}"` : m)));
  };
  swap(pkgFile, 1);
  swap(lockFile, 2); // the two at the top are Yard's own
  const text = fs.readFileSync(featFile, 'utf8');
  const news = withNews(JSON.parse(text), version, date).whatsNew[0];
  fs.writeFileSync(featFile, text
    .replace(`"version": "${from}"`, `"version": "${version}"`)
    .replace(/"updated": "[^"]*"/, `"updated": "${date}"`)
    .replace('"whatsNew": [\n', `"whatsNew": [\n    { "version": "${version}", "date": "${date}", "items": [\n      ${JSON.stringify(news.items[0])}\n    ] },\n`));
  return version;
}

if (require.main === module) {
  if (process.argv[2] === 'apply') console.log(apply());
  else {
    const { execFileSync } = require('child_process');
    const current = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8')).packages['node_modules/electron'].version;
    const all = JSON.parse(execFileSync('npm', ['view', 'electron', 'versions', '--json'], { encoding: 'utf8', maxBuffer: 1e8 }));
    const d = decide(current, all);
    console.log(`current=${current}\nupdate=${d.update}\nnextline=${d.nextLine}`);
  }
}

module.exports = { decide, nextPatch, withNews };
