'use strict';
// School mode: a school writes its rules once in a small settings file,
// yard-school.json, and every school computer with Yard follows them.
// The file sits where students can't change it (C:\ProgramData\Yard on
// Windows), is made on yardbrowser.com/school, and holds only rules and
// links, never students' names. Nothing about students is sent anywhere.

const crypto = require('crypto');
const path = require('path');
const work = require('./workmode');

const FILE = 'yard-school.json';
const MOE = { name: 'Ministry of Education', url: 'https://www.moe.gov.tt/' };
const AI_SITES = ['chatgpt', 'perplexity', 'claude'];

// Where Yard looks for the file, most protected place first.
function policyPaths(platform, execPath, env = {}) {
  const out = [];
  if (platform === 'win32') {
    out.push(path.win32.join(env.ProgramData || 'C:\\ProgramData', 'Yard', FILE));
    if (execPath) out.push(path.win32.join(path.win32.dirname(execPath), FILE));
  } else if (platform === 'darwin') {
    out.push(path.posix.join('/Library/Application Support/Yard', FILE));
  } else {
    out.push(path.posix.join('/etc/yard', FILE));
  }
  return out;
}

function cleanLinks(list) {
  const out = [];
  for (const l of Array.isArray(list) ? list : []) {
    const name = String((l && l.name) || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    let url = String((l && l.url) || '').trim();
    if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`;
    try { url = new URL(url).href; } catch (_) { continue; }
    if (!/^https:\/\//i.test(url) || !name) continue;
    if (!out.some((o) => o.url === url)) out.push({ name, url });
  }
  return out.slice(0, 24);
}

// The file as Yard uses it, with the school's level deciding the defaults.
// Returns null when the file is not a Yard school file.
function normalize(raw) {
  if (!raw || typeof raw !== 'object' || raw.yardSchool !== 1) return null;
  const level = raw.level === 'primary' ? 'primary' : 'secondary';
  const primary = level === 'primary';
  const bool = (v, d) => (typeof v === 'boolean' ? v : d);
  const ask = raw.askYard && typeof raw.askYard === 'object' ? raw.askYard : {};
  const pin = raw.teacherPin && typeof raw.teacherPin === 'object' ? raw.teacherPin : null;
  const shelf = cleanLinks(raw.shelf);
  if (!shelf.some((l) => /(^|\.)moe\.gov\.tt$/i.test(new URL(l.url).hostname))) shelf.unshift({ ...MOE });
  return {
    school: String(raw.school || 'Your school').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Your school',
    level,
    safeSearch: bool(raw.safeSearch, true),
    blockAdult: bool(raw.blockAdult, true),
    blockGambling: bool(raw.blockGambling, true),
    blockedSites: work.cleanSites(raw.blockedSites),
    allowedOnly: bool(raw.allowedOnly, primary),
    allowedSites: work.cleanSites(raw.allowedSites),
    privateTabs: bool(raw.privateTabs, false),
    extensions: bool(raw.extensions, false),
    askYard: {
      enabled: primary ? false : bool(ask.enabled, false),
      sites: (Array.isArray(ask.sites) ? ask.sites : []).filter((s) => AI_SITES.includes(s)),
    },
    shelf,
    teacherPin: pin && /^[A-Za-z0-9+/=]{16,}$/.test(String(pin.salt)) && /^[A-Za-z0-9+/=]{40,}$/.test(String(pin.hash))
      ? { salt: String(pin.salt), hash: String(pin.hash), iterations: Math.min(1e6, Math.max(1e5, Number(pin.iterations) || 150000)) }
      : null,
  };
}

function parse(text) {
  try { return normalize(JSON.parse(String(text).replace(/^\uFEFF/, ''))); } catch (_) { return null; }
}

// The teacher PIN, made on yardbrowser.com/school with PBKDF2-SHA256.
function checkTeacherPin(pin, tp) {
  if (!tp || !/^\d{4,8}$/.test(String(pin || ''))) return false;
  const want = Buffer.from(tp.hash, 'base64');
  const got = crypto.pbkdf2Sync(String(pin), Buffer.from(tp.salt, 'base64'), tp.iterations, want.length || 32, 'sha256');
  return want.length > 0 && got.length === want.length && crypto.timingSafeEqual(got, want);
}

// ---- Safe search: the big search engines in their strictest setting.
function safeSearchUrl(url) {
  let u;
  try { u = new URL(url); } catch (_) { return null; }
  const h = u.hostname.toLowerCase();
  const set = (k, v) => { if (u.searchParams.get(k) === v) return false; u.searchParams.set(k, v); return true; };
  let changed = false;
  if (/(^|\.)google\.[a-z.]+$/.test(h) && /^\/(search|images|webhp|$)/.test(u.pathname)) changed = set('safe', 'active');
  else if (/(^|\.)bing\.com$/.test(h) && /^\/(search|images|videos)/.test(u.pathname)) changed = set('adlt', 'strict');
  else if (/(^|\.)search\.brave\.com$/.test(h)) changed = set('safesearch', 'strict');
  else if (/(^|\.)duckduckgo\.com$/.test(h) && u.searchParams.has('q')) changed = set('kp', '1');
  else if (/(^|\.)search\.yahoo\.com$/.test(h)) changed = set('vm', 'r');
  else if (/(^|\.)youtube\.com$/.test(h)) return null; // YouTube's Restricted Mode is a header: see youtubeRestrict
  return changed ? u.href : null;
}

// ---- Blocked sites. A short list plus words in the site's name; schools add their own.
const ADULT = ['pornhub.com', 'xvideos.com', 'xnxx.com', 'xhamster.com', 'redtube.com', 'youporn.com', 'onlyfans.com', 'chaturbate.com', 'stripchat.com', 'spankbang.com', 'brazzers.com', 'livejasmin.com', 'bongacams.com', 'cam4.com', 'eporner.com', 'rule34.xxx', 'fansly.com'];
const GAMBLING = ['bet365.com', 'betway.com', 'stake.com', 'pokerstars.com', 'draftkings.com', 'fanduel.com', 'williamhill.com', '1xbet.com', 'bovada.lv', 'betfair.com', 'ladbrokes.com', 'unibet.com', 'casino.com', 'roobet.com', 'betmgm.com', 'caesars.com'];
const ADULT_WORDS = /(^|[.-])(porn|xxx|sex(cam|chat)?|nsfw|hentai|nude|camgirl|escort)s?([.-]|$)|porn/;
const GAMBLING_WORDS = /(^|[.-])(casino|poker|betting|sportsbook|slots|roulette|blackjack)([.-]|$)/;

const onList = (host, list) => list.some((s) => host === s || host.endsWith(`.${s}`));

// Why a page may not open in School mode, or '' when it may.
function blockedReason(url, p) {
  if (!p) return '';
  let host;
  try { host = new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch (_) { return ''; }
  if (onList(host, p.blockedSites)) return 'school';
  if (p.blockAdult && (onList(host, ADULT) || ADULT_WORDS.test(host) || /\.(xxx|porn|sex|adult)$/.test(host))) return 'adult';
  if (p.blockGambling && (onList(host, GAMBLING) || GAMBLING_WORDS.test(host) || /\.(bet|casino|poker)$/.test(host))) return 'gambling';
  if (p.allowedOnly) {
    const shelfHosts = p.shelf.map((l) => new URL(l.url).hostname.replace(/^www\./, ''));
    if (!work.allowed(url, [...p.allowedSites, ...shelfHosts])) return 'notallowed';
  }
  return '';
}

// The AI site Ask Yard may use for a question, or '' when Ask Yard is off.
function askSite(p, wanted) {
  if (!p) return wanted;
  if (!p.askYard.enabled || !p.askYard.sites.length) return '';
  return p.askYard.sites.includes(wanted) ? wanted : p.askYard.sites[0];
}

module.exports = { FILE, MOE, AI_SITES, policyPaths, normalize, parse, checkTeacherPin, safeSearchUrl, blockedReason, askSite, cleanLinks };
