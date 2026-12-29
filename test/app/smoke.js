'use strict';
// Starts the real Yard and uses it: "npm run smoke" (on Linux without a screen:
// xvfb-run -a npm run smoke). Needs no internet. Every release and every engine
// update has to pass this.

const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.join(__dirname, '..', '..');
const PORT = 9333;
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'yard-smoke-'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- a small website to visit
const page = (title, body) => `<!doctype html><meta charset=utf-8><title>${title}</title>${body}`;
const PAGES = {
  '/': page('Smoke home', '<h1>Home</h1><p>needle and needle</p>'),
  '/two': page('Smoke two', '<h1>Two</h1>'),
  '/popup': page('Smoke popup', '<button id=b style="position:fixed;left:0;top:0;width:200px;height:100px" onclick="window.open(\'/two?clicked\',\'c\',\'width=300,height=300\')">x</button><script>if(location.search)setTimeout(()=>window.open("/two?unasked","u","width=300,height=300"),300)</script>'),
  '/long': page('Smoke long', `<body style="margin:0">${'<div style="height:500px;border-bottom:2px solid #000">x</div>'.repeat(12)}`),
  '/login': page('Smoke login', '<form><input id=t autofocus></form>'),
};
const server = http.createServer((q, r) => {
  const p = q.url.split('?')[0];
  if (p === '/file') { r.writeHead(200, { 'content-type': 'text/plain', 'content-disposition': 'attachment; filename="smoke.txt"' }); r.end('ok'); return; }
  r.writeHead(PAGES[p] ? 200 : 404, { 'content-type': 'text/html' });
  r.end(PAGES[p] || 'none');
});

// ---- talking to the running app
const targets = async () => (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const find = async (part, tries = 40) => {
  for (let i = 0; i < tries; i++) {
    const t = (await targets().catch(() => [])).find((x) => x.url.includes(part) && x.webSocketDebuggerUrl);
    if (t) return t;
    await wait(150);
  }
  return null;
};
class Page {
  static async open(target) {
    const p = new Page();
    p.n = 0; p.waiting = new Map(); p.errors = [];
    p.ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { p.ws.onopen = res; p.ws.onerror = () => rej(new Error('cannot connect')); });
    p.ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.method === 'Runtime.exceptionThrown') p.errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
      const w = p.waiting.get(d.id);
      if (w) { p.waiting.delete(d.id); if (d.error) w.rej(new Error(d.error.message)); else w.res(d.result); }
    };
    await p.send('Runtime.enable');
    return p;
  }
  send(method, params = {}) {
    const id = ++this.n;
    return new Promise((res, rej) => {
      this.waiting.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => { if (this.waiting.delete(id)) rej(new Error(`${method} timed out`)); }, 20000);
    });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
  async click(x, y) {
    for (const type of ['mousePressed', 'mouseReleased']) await this.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  }
}

let app = null;
let log = '';
async function start() {
  app = spawn(require('electron'), [root, '--no-sandbox', `--remote-debugging-port=${PORT}`, `--user-data-dir=${path.join(home, 'data')}`], {
    env: { ...process.env, HOME: home, USERPROFILE: home }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  app.stdout.on('data', (d) => { log += d; });
  app.stderr.on('data', (d) => { log += d; });
  const t = await find('ui/index.html', 200);
  if (!t) throw new Error(`Yard did not open.\n${log.slice(-3000)}`);
  await wait(1500);
  return Page.open(t);
}
async function stop() {
  const gone = new Promise((r) => { app.once('exit', r); });
  app.kill('SIGTERM');
  await Promise.race([gone, wait(8000)]);
  app.kill('SIGKILL');
  await wait(500);
}

let failed = 0;
async function check(name, fn) {
  try {
    const why = await Promise.race([fn(), wait(45000).then(() => 'took too long')]);
    if (why === true) { console.log(`ok    ${name}`); return; }
    failed += 1; console.log(`FAIL  ${name}: ${JSON.stringify(why)}`);
  } catch (e) { failed += 1; console.log(`FAIL  ${name}: ${e.message}`); }
}

(async () => {
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
  const B = `http://127.0.0.1:${server.address().port}`;
  let ui = await start();
  const y = (call) => ui.eval(`window.yard.${call}`);
  const state = () => y('getState()');
  const go = async (url, ms = 1500) => { await y(`go(${JSON.stringify(url)})`); await wait(ms); };
  const title = async () => { const s = await state(); return s.tabs.find((t) => t.id === s.activeId).title; };
  const until = async (fn, ms = 8000) => { const end = Date.now() + ms; let v; do { v = await fn(); if (v) return v; await wait(150); } while (Date.now() < end); return v; };

  await check('opens a page', async () => { await go(`${B}/`); return (await title()) === 'Smoke home' || await title(); });
  await check('looks like Chrome to websites', async () => {
    const p = await Page.open(await find(`${B}/`));
    const ua = await p.eval('navigator.userAgent');
    return (/Chrome\/\d+/.test(ua) && !/Electron|yard/i.test(ua)) || ua;
  });
  await check('back and forward', async () => {
    await go(`${B}/two`); await y('back()');
    if (!await until(async () => (await state()).url === `${B}/`)) return (await state()).url;
    await y('forward()');
    return !!(await until(async () => (await state()).url === `${B}/two`)) || (await state()).url;
  });
  await check('opens and closes tabs', async () => {
    await y('newTab()'); await wait(800);
    const n = (await state()).tabs.length;
    await y(`closeTab(${(await state()).activeId})`);
    return !!(await until(async () => (await state()).tabs.length === n - 1)) || n;
  });
  await check('websites cannot reach Yard', async () => {
    const p = await Page.open(await find(`${B}/two`));
    return (await p.eval('typeof window.yard + typeof window.require + typeof window.process')) === 'undefinedundefinedundefined';
  });
  await check('find on page', async () => {
    await go(`${B}/`); await y('openFind()'); await y('find("needle")');
    const f = await until(async () => { const s = (await state()).find; return s && s.total === 2; });
    await y('closeFind()');
    return !!f;
  });
  await check('unasked pop-up is blocked', async () => {
    await go(`${B}/popup?auto`, 2000);
    const s = await state();
    const opened = (await targets()).some((t) => t.url.includes('unasked'));
    await y('answerPermission("dismiss")');
    return (!opened && !!s.permissionPrompt) || { opened, prompt: s.permissionPrompt };
  });
  await check('clicked pop-up opens', async () => {
    const p = await Page.open(await find('/popup?auto'));
    await p.click(50, 50);
    const t = await find('two?clicked');
    if (t) await fetch(`http://127.0.0.1:${PORT}/json/close/${t.id}`);
    return !!t;
  });
  await check('download', async () => {
    await go(`${B}/file`, 500);
    return !!(await until(async () => (await y('getDownloads()')).some((d) => d.name.startsWith('smoke') && d.state === 'completed'))) || await y('getDownloads()');
  });
  await check('deleting a download removes the file', async () => {
    const d = (await y('getDownloads()'))[0];
    if (!d.exists || !fs.existsSync(d.path)) return 'file was not there';
    const r = await y(`deleteDownload(${JSON.stringify(d.id)})`);
    return (r === 'deleted' && !fs.existsSync(d.path) && !(await y('getDownloads()')).length) || r;
  });
  await check('a site that is down gets a message', async () => {
    await go('http://127.0.0.1:8/', 500); // nothing answers there
    const t = await find('insecure.html');
    if (!t) return 'no message';
    await y('back()'); await wait(800);
    return true;
  });
  await check('screenshot of the whole page', async () => {
    await go(`${B}/long`); await y('shotOpen("full")');
    const t = await find('ui/shot.html');
    if (!t) return 'editor did not open';
    const p = await Page.open(t);
    const h = await until(() => p.eval('document.getElementById("base").height > 400 && document.getElementById("base").height'), 20000);
    await y('shotClose()'); await wait(500);
    return h >= 6000 || h;
  });
  await check('Yard Search opens', async () => {
    await y('go("hello smoke test")');
    const ok = await until(async () => (await state()).searchOpen);
    await y('closeSearch()'); await wait(300);
    return !!ok;
  });
  await check('side by side', async () => {
    await y('splitToggle()');
    const on = await until(async () => (await state()).splitIds.length === 2);
    await y('splitToggle()');
    return !!on && !!(await until(async () => (await state()).splitIds.length === 0));
  });
  await check('private tab leaves no history', async () => {
    await y('newPrivateTab()'); await wait(900);
    if (!(await state()).private) return 'not private';
    await go(`${B}/two?secret`);
    const h = JSON.stringify(await y('getHistory()'));
    await y(`closeTab(${(await state()).activeId})`); await wait(600);
    return !h.includes('secret');
  });
  await check('settings are kept', async () => {
    await y('setSetting("theme", "light")'); await wait(400);
    const light = !(await state()).dark;
    await y('setSetting("theme", "dark")'); await wait(400);
    return (light && (await state()).dark);
  });
  for (const [name, file] of [['home', 'newtab'], ['history', 'history'], ['bookmarks', 'bookmarks'], ['downloads', 'downloads'], ['settings', 'settings'], ['passwords', 'passwords'], ['extensions', 'extensions'], ['addresses', 'addresses'], ['shortcuts', 'shortcuts'], ['import', 'import'], ['features', 'features']]) {
    await check(`page: ${name}`, async () => {
      await y(`openPage("${name}")`);
      const t = await find(`ui/${file}.html`);
      if (!t) return 'did not open';
      const p = await Page.open(t); // also reports errors that already happened
      await wait(500);
      const n = await p.eval('document.body.innerText.length');
      return (n > 40 && !p.errors.length) || { n, errors: p.errors };
    });
  }
  await check('a crashed page comes back', async () => {
    await go(`${B}/two?crash`);
    const p = await Page.open(await find('two?crash'));
    p.send('Page.crash').catch(() => {});
    await wait(2500);
    const again = await Page.open(await find('two?crash'));
    return (await again.eval('document.title')) === 'Smoke two';
  });
  await check('tabs come back after a restart', async () => {
    await go(`${B}/two?kept`, 2500);
    await stop();
    ui = await start();
    return !!(await until(async () => (await state()).url.endsWith('two?kept'))) || (await state()).url;
  });
  await stop();
  await check('no hidden errors', async () => {
    const bad = log.split('\n').filter((l) => /UnhandledPromiseRejection|Uncaught Exception|TypeError|ReferenceError|Error occurred in handler/.test(l));
    return !bad.length || bad.slice(0, 5);
  });
  server.close();
  console.log(failed ? `\n${failed} failed` : '\nYard works on this engine.');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e.message); if (app) app.kill('SIGKILL'); process.exit(1); });
