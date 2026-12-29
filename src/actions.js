'use strict';
// Things you can do by typing them into the address bar: "close all
// facebook tabs", "dark mode", "summarise this page", "/history" ...
// match() returns rows for the Yard Search window; each carries an action
// string that main.js carries out (see runAction there).

const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return ''; } };
const clean = (t) => String(t || '').trim().replace(/\s+/g, ' ').replace(/[.!?]+$/, '');
const { typedMode: shotMode } = require('./shot');

// Pages Yard can open, by the words people use for them.
const PAGES = [
  { id: 'history', words: /^(my )?(browsing )?history$/, title: 'Open history' },
  { id: 'bookmarks', words: /^(my )?(bookmarks?|favou?rites|saved (sites|pages))$/, title: 'Open bookmarks' },
  { id: 'downloads', words: /^(my )?downloads?$/, title: 'Open downloads' },
  { id: 'settings', words: /^(yard )?(settings|preferences|options)$/, title: 'Open settings' },
  { id: 'passwords', words: /^(my )?(saved )?passwords?$/, title: 'Open passwords' },
  { id: 'extensions', words: /^(my )?(extensions?|add-?ons?|plugins?)$/, title: 'Open extensions' },
  { id: 'addresses', words: /^(my )?(saved )?addresses$/, title: 'Open saved addresses' },
  { id: 'shortcuts', words: /^(my )?(yard )?shortcuts?$/, title: 'Open Yard Shortcuts' },
  { id: 'features', words: /^(what can yard do|what('s| is) new|yard features|features|help|what yard can do)$/, title: 'What Yard can do' },
];

// ctx: { tabs: [{ id, title, url, active }], page: { url, title } | null,
//        theme: 'dark' | 'light', aiReady: bool }
// Returns [{ action, title, sub, strong }]. strong = the words were clearly
// a command (they go above web search); otherwise they go below it.
function match(text, ctx = {}) {
  const raw = clean(text);
  const slash = raw.startsWith('/');
  const q = raw.replace(/^\//, '').toLowerCase();
  if (!q) return [];
  const tabs = ctx.tabs || [];
  const out = [];
  const add = (action, title, sub, strong = true) => {
    if (!out.some((o) => o.action === action)) out.push({ action, title, sub: sub || '', strong: strong || slash });
  };
  const onPage = ctx.page && /^https?:/.test(ctx.page.url || '');

  // Pages: "history", "open my bookmarks", "/settings"
  const bare = q.replace(/^(open|show|go to|show me|view)\s+/, '');
  for (const p of PAGES) if (p.words.test(bare)) add(`page:${p.id}`, p.title, 'Yard', true);
  // "find my downloaded pdf", "where is my download"
  if (/\b(downloaded|my downloads?|download folder)\b/.test(q) && !out.length) add('page:downloads', 'Open downloads', 'Find a file you downloaded', true);
  if (/\b(history|visited|i (saw|was on|looked at))\b/.test(q) && /\b(find|search|yesterday|last week|earlier|that (site|page|website|video))\b/.test(q)) {
    add('page:history', 'Search your history', 'Open history to look back', false);
  }

  // Closing tabs: "close all facebook tabs", "close youtube tabs", "close other tabs"
  let m = q.match(/^close (all |the |my )*(other|others) tabs?$/);
  if (m) {
    const n = tabs.filter((t) => !t.active).length;
    if (n) add('close-other', `Close ${n} other ${n === 1 ? 'tab' : 'tabs'}`, 'Keep this one open');
  } else if ((m = q.match(/^close (all |the |my )*(.+?) tabs?$/))) {
    const word = m[2].replace(/^(of )?(the )?/, '').trim();
    const hits = tabs.filter((t) => `${hostOf(t.url)} ${t.title || ''}`.toLowerCase().includes(word));
    if (hits.length) {
      const name = word.charAt(0).toUpperCase() + word.slice(1);
      add(`close-tabs:${hits.map((t) => t.id).join(',')}`, `Close ${hits.length} ${name} ${hits.length === 1 ? 'tab' : 'tabs'}`, hits.slice(0, 3).map((t) => t.title || hostOf(t.url)).join(' · '));
    }
  } else if (/^close (this |the )?(tab|page)$/.test(q)) add('close-this', 'Close this tab', '');

  // Side by Side: "side by side", "split screen", "split with youtube", "end split"
  if (/^(end|close|stop|exit) (side by side|split( screen| view)?)$/.test(q)) add('split:end', 'End Side by Side', 'Back to one page');
  else if (/^(split |side by side )?(top and bottom|one above the other|stacked)$/.test(q)) add('split:rows', 'Side by Side, top and bottom', 'One page above the other');
  else if (/^(split |side by side )?(left and right)$/.test(q)) add('split:cols', 'Side by Side, left and right', 'Pages next to each other');
  else if (/^swap (sides|pages)$/.test(q)) add('split:swap', 'Swap sides', 'Switch the two pages around');
  else if (/^save (this )?(pair|split)$/.test(q)) add('split:save', 'Save this pair', 'Open these two pages together later from Side by Side');
  else if ((m = q.match(/^(side by side|split( screen| view)?|two pages)( with (.+))?$/))) {
    const word = (m[4] || '').trim();
    const hits = word ? tabs.filter((t) => !t.active && `${hostOf(t.url)} ${t.title || ''}`.toLowerCase().includes(word)) : [];
    if (hits.length) add(`split:${hits[0].id}`, `Side by Side with ${hits[0].title || hostOf(hits[0].url)}`, 'Two pages in one window');
    else add('split:new', 'Side by Side', 'This page and a new tab, in one window');
  }

  // Look: "dark mode", "make it darker", "light theme"
  if (/^(make (it|the browser|yard|this) )?(dark(er)?|night)( mode| theme)?$|^(turn on |switch to )?dark (mode|theme)$/.test(q)) {
    add('theme:dark', 'Switch to the dark look', ctx.theme === 'dark' ? 'It’s already dark' : 'Yard’s navy and gold');
  }
  if (/^(make (it|the browser|yard|this) )?(light(er)?|brighter|day)( mode| theme)?$|^(turn on |switch to )?light (mode|theme)$/.test(q)) {
    add('theme:light', 'Switch to the light look', ctx.theme === 'light' ? 'It’s already light' : '');
  }

  // This page
  if (onPage) {
    if (/^(summari[sz]e|sum up|tl;?dr|give me (a|the) summary( of)?)( (this|the))?( (page|site|website|article|video))?$/.test(q)) {
      add('assistant:summarise', 'Summarise this page', ctx.aiReady ? ctx.page.title || hostOf(ctx.page.url) : 'Needs your AI key (Settings)');
    }
    if (/^translate( (this|the))?( page| site| website)?( (to|into) english)?$/.test(q)) add('translate', 'Translate this page', 'Into English, with your AI');
    if (/^(bookmark|save|star) (this|the page|this page|it)$/.test(q)) add('bookmark', 'Bookmark this page', ctx.page.title || '');
    if (/^print( (this|the))?( page)?$/.test(q)) add('print', 'Print this page', '');
    { const sm = shotMode(q); if (sm) add(`shot:${sm}`, sm === 'full' ? 'Screenshot the whole page' : sm === 'area' ? 'Screenshot part of the page' : 'Take a screenshot', sm === 'visible' ? 'Saves it to Pictures › Screenshots and copies it · Ctrl+Shift+X' : 'Then mark it up, Save and copy'); }
    if (/^(think( it)? through|check this( page| article)?|is this (true|real|fake)\??|fact ?check( this)?)$/.test(q)) add('think', 'Think it through', 'Four questions to ask about this page');
    if (/^(install|pin|add)( this)?( (site|page|website))? as (an )?app$|^make (this|it) an app$/.test(q)) add('install-app', 'Install this site as an app', `${hostOf(ctx.page.url)} in its own window, with its own icon`);
    if (/^(keep|make) (this |the )?(site|website|page) light$|^(this )?(site|website) (is )?too dark$/.test(q)) add('keep-light', 'Keep this site light', `Show ${hostOf(ctx.page.url)} in its own colours, or make it dark again`);
    if (/^(reset|fix|clear) (this )?(site|website)( data)?$|^sign out of this site$/.test(q)) add('reset-site', 'Reset this site', `Sign out of ${hostOf(ctx.page.url)} and clear what it saved`);
    m = q.match(/^find (.+?) on (this |the )?page$/);
    if (m) add(`find:${m[1].slice(0, 100)}`, `Find “${m[1]}” on this page`, '');
    else if (/^find( on)?( this)? page$/.test(q)) add('find:', 'Find on this page', 'Ctrl+F');
    if (/^zoom in$|^(make (it|text|the text) )?bigger$/.test(q)) add('zoom:in', 'Zoom in', '');
    if (/^zoom out$|^(make (it|text|the text) )?smaller$/.test(q)) add('zoom:out', 'Zoom out', '');
    if (/^(reset zoom|actual size|normal size)$/.test(q)) add('zoom:reset', 'Reset zoom', '');
  }
  if (/^compare( (my|these|the|open|all))*( (tabs|pages|sites|websites))?$/.test(q) && tabs.length > 1) {
    add('assistant:compare', 'Compare your open tabs', ctx.aiReady ? `${Math.min(tabs.length, 6)} tabs, side by side` : 'Needs your AI key (Settings)');
  }

  // Tabs and windows
  if (/^(reopen|restore|undo close|bring back)( (the )?(last |closed )*(tab|page))?$/.test(q)) add('reopen', 'Reopen the last closed tab', 'Ctrl+Shift+T');
  if (/^(new |open (a )?)?(private|incognito)( tab| window| mode)?$/.test(q)) add('private', 'Open a private tab', 'Nothing is saved');
  if (/^(new|open (a )?new) tab$/.test(q)) add('new-tab', 'Open a new tab', '');

  // "/tabs", "/ask ..." are handled by the caller; "/" alone lists commands.
  return out.slice(0, 3);
}

// "/ask why is the sky blue" -> { kind: 'ask', text }; "/tabs face" -> tabs
function prefix(text) {
  const m = String(text || '').trim().match(/^\/(ask|tabs|history|bookmarks|downloads)\b\s*(.*)$/i);
  return m ? { kind: m[1].toLowerCase(), text: m[2].trim() } : null;
}

// Open tabs whose title or site matches every word typed.
function tabMatches(text, tabs, limit = 3) {
  const words = String(text || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const scored = [];
  for (const t of tabs) {
    if (t.active || !/^https?:/.test(t.url || '')) continue;
    const host = hostOf(t.url);
    const hay = `${host} ${t.title || ''}`.toLowerCase();
    if (!words.every((w) => hay.includes(w))) continue;
    let score = 0;
    if (host.startsWith(words[0]) || host.split('.').some((p) => p.startsWith(words[0]))) score += 10;
    if ((t.title || '').toLowerCase().startsWith(words[0])) score += 4;
    scored.push({ t, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(({ t, score }) => ({ id: t.id, title: t.title || hostOf(t.url), url: t.url, strong: score >= 10 }));
}

module.exports = { match, prefix, tabMatches, PAGES };
