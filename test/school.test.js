'use strict';
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const s = require('../src/school');

const base = { yardSchool: 1, school: 'Arima Secondary', level: 'secondary' };

test('only real Yard school files are used', () => {
  assert.strictEqual(s.parse('{"school":"x"}'), null);
  assert.strictEqual(s.parse('not json'), null);
  assert.ok(s.parse(JSON.stringify(base)));
});

test('level decides the defaults; the Ministry of Education is always on the shelf', () => {
  const sec = s.normalize(base);
  assert.strictEqual(sec.allowedOnly, false);
  assert.strictEqual(sec.privateTabs, false);
  assert.strictEqual(sec.askYard.enabled, false);
  assert.strictEqual(sec.shelf[0].name, 'Ministry of Education');
  const pri = s.normalize({ ...base, level: 'primary', askYard: { enabled: true, sites: ['chatgpt'] } });
  assert.strictEqual(pri.allowedOnly, true);
  assert.strictEqual(pri.askYard.enabled, false, 'never on for primary');
  const own = s.normalize({ ...base, shelf: [{ name: 'MoE', url: 'https://www.moe.gov.tt/' }, { name: 'Timetable', url: 'school.edu.tt/times' }] });
  assert.strictEqual(own.shelf.length, 2);
  assert.strictEqual(own.shelf[1].url, 'https://school.edu.tt/times');
});

test('safe search is forced on the big search engines', () => {
  assert.match(s.safeSearchUrl('https://www.google.com/search?q=cats'), /safe=active/);
  assert.strictEqual(s.safeSearchUrl('https://www.google.com/search?q=cats&safe=active'), null);
  assert.match(s.safeSearchUrl('https://www.bing.com/search?q=cats'), /adlt=strict/);
  assert.match(s.safeSearchUrl('https://search.brave.com/search?q=cats'), /safesearch=strict/);
  assert.match(s.safeSearchUrl('https://duckduckgo.com/?q=cats'), /kp=1/);
  assert.strictEqual(s.safeSearchUrl('https://www.google.com/maps'), null);
  assert.strictEqual(s.safeSearchUrl('https://example.com/search?q=x'), null);
});

test('blocked and allowed sites', () => {
  const p = s.normalize({ ...base, blockedSites: ['tiktok.com'] });
  assert.strictEqual(s.blockedReason('https://www.tiktok.com/x', p), 'school');
  assert.strictEqual(s.blockedReason('https://pornhub.com/', p), 'adult');
  assert.strictEqual(s.blockedReason('https://free-porn-videos.net/', p), 'adult');
  assert.strictEqual(s.blockedReason('https://www.bet365.com/', p), 'gambling');
  assert.strictEqual(s.blockedReason('https://bestcasino.io/', p), '', 'only whole words in the name');
  assert.strictEqual(s.blockedReason('https://online-casino.io/', p), 'gambling');
  assert.strictEqual(s.blockedReason('https://essex.ac.uk/', p), '', 'no false match on "sex" inside a word');
  assert.strictEqual(s.blockedReason('https://www.wikipedia.org/', p), '');
  const pri = s.normalize({ ...base, level: 'primary', allowedSites: ['khanacademy.org'] });
  assert.strictEqual(s.blockedReason('https://www.khanacademy.org/math', pri), '');
  assert.strictEqual(s.blockedReason('https://www.moe.gov.tt/', pri), '', 'shelf links always open');
  assert.strictEqual(s.blockedReason('https://www.youtube.com/', pri), 'notallowed');
});

test('Ask Yard only goes to the AI sites the school allows', () => {
  const off = s.normalize(base);
  assert.strictEqual(s.askSite(off, 'chatgpt'), '');
  const on = s.normalize({ ...base, askYard: { enabled: true, sites: ['perplexity'] } });
  assert.strictEqual(s.askSite(on, 'claude'), 'perplexity');
  assert.strictEqual(s.askSite(on, 'perplexity'), 'perplexity');
  assert.strictEqual(s.askSite(null, 'claude'), 'claude', 'no school file: unchanged');
});

test('teacher PIN made with PBKDF2 on the website', () => {
  const salt = crypto.randomBytes(16);
  const hash = crypto.pbkdf2Sync('2468', salt, 150000, 32, 'sha256');
  const p = s.normalize({ ...base, teacherPin: { salt: salt.toString('base64'), hash: hash.toString('base64'), iterations: 150000 } });
  assert.ok(s.checkTeacherPin('2468', p.teacherPin));
  assert.ok(!s.checkTeacherPin('1357', p.teacherPin));
  assert.ok(!s.checkTeacherPin('2468', null));
});

test('the file is looked for where students cannot change it', () => {
  const w = s.policyPaths('win32', 'C:\\Program Files\\Yard\\Yard.exe', { ProgramData: 'C:\\ProgramData' });
  assert.strictEqual(w[0], 'C:\\ProgramData\\Yard\\yard-school.json');
  assert.strictEqual(w[1], 'C:\\Program Files\\Yard\\yard-school.json');
  assert.strictEqual(s.policyPaths('linux')[0], '/etc/yard/yard-school.json');
});
