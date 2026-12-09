'use strict';
// Country profiles: what "local" means for the start page news, money
// shortcuts, search boost, currency card and weather. Countries without a
// full profile still get the search boost, currency and weather basics.

const NEAR = /\b(near me|nearby|close to me|open now|deliver(y|s)? to)\b/i;

const PROFILES = {
  TT: {
    name: 'Trinidad and Tobago', short: 'Trinidad & Tobago', currency: 'TTD', city: 'port-of-spain', wipay: true,
    places: /\b(trinidad|tobago|t&t|trini|port of spain|arima|chaguanas|san fernando|scarborough|couva|sangre grande|point fortin|diego martin|tunapuna|curepe|st\.? augustine|maraval|westmoorings|princes town|penal|siparia|marabella|claxton bay|carenage|laventille|morvant|barataria|el socorro|piarco|valencia|mayaro|toco|cedros|crown point|plymouth)\b/i,
    banks: [
      { id: 'republic', name: 'Republic Bank', url: 'https://republiconline.republictt.com/' },
      { id: 'firstcitizens', name: 'First Citizens', url: 'https://www.firstcitizensgroup.com/tt/' },
      { id: 'scotiabank', name: 'Scotiabank', url: 'https://tt.scotiabank.com/' },
      { id: 'rbc', name: 'RBC Royal Bank', url: 'https://www.rbcroyalbank.com/caribbean/digital-hub/' },
    ],
    news: [
      { name: 'CNC3', url: 'https://www.cnc3.co.tt/feed/' },
      { name: 'TTT News', url: 'https://ttt.live/feed/' },
      { name: 'Trinidad Express', url: 'https://trinidadexpress.com/search/?f=rss&t=article&l=20&s=start_time&sd=desc' },
    ],
  },
  JM: {
    name: 'Jamaica', short: 'Jamaica', currency: 'JMD', city: 'kingston', wipay: true,
    places: /\b(jamaica|kingston|montego bay|mobay|spanish town|portmore|ocho rios|mandeville|may pen|negril|half way tree|st\.? ann|st\.? catherine|st\.? andrew|savanna-la-mar|port antonio|morant bay)\b/i,
    banks: [
      { id: 'ncb', name: 'NCB', url: 'https://www.jncb.com/' },
      { id: 'jnbank', name: 'JN Bank', url: 'https://www.jnbank.com/jn-live-online-banking/online-banking/' },
    ],
    news: [
      { name: 'Jamaica Observer', url: 'https://www.jamaicaobserver.com/app/latest/' },
    ],
  },
  BB: {
    name: 'Barbados', short: 'Barbados', currency: 'BBD', city: 'bridgetown', wipay: true,
    places: /\b(barbados|bajan|bridgetown|speightstown|oistins|holetown|warrens|christ church|st\.? michael|st\.? james|st\.? philip|bathsheba|wildey)\b/i,
    banks: [
      { id: 'republic-bb', name: 'Republic Bank', url: 'https://www.republicbarbados.com/' },
      { id: 'cibc-bb', name: 'CIBC Caribbean', url: 'https://www.cibccaribbean.com/' },
      { id: 'scotiabank-bb', name: 'Scotiabank', url: 'https://bb.scotiabank.com/personal.html' },
      { id: 'rbc-bb', name: 'RBC Royal Bank', url: 'https://www.rbcroyalbank.com/caribbean/bb' },
      { id: 'firstcitizens-bb', name: 'First Citizens', url: 'https://www.firstcitizensgroup.com/bb/' },
      { id: 'sagicor-bb', name: 'Sagicor Bank', url: 'https://sagicor.bank/' },
    ],
    news: [
      { name: 'Nation News', url: 'https://nationnews.com/feed/' },
      { name: 'CBC', url: 'https://www.cbc.bb/feed/' },
      { name: 'Barbados Today', url: 'https://barbadostoday.bb/feed/' },
    ],
  },
  GY: {
    name: 'Guyana', short: 'Guyana', currency: 'GYD', city: 'georgetown', wipay: true,
    places: /\b(guyana|georgetown|linden|new amsterdam|berbice|essequibo|demerara|diamond|providence|bartica|lethem|anna regina|rose hall|corriverton|parika)\b/i,
    banks: [
      { id: 'republic-gy', name: 'Republic Bank', url: 'https://www.republicguyana.com/' },
      { id: 'gbti', name: 'GBTI', url: 'https://www.gbtibank.com/' },
      { id: 'demerara', name: 'Demerara Bank', url: 'https://www.demerarabank.com/' },
    ],
    news: [
      { name: 'Stabroek News', url: 'https://www.stabroeknews.com/feed/' },
      { name: 'Kaieteur News', url: 'https://www.kaieteurnewsonline.com/feed/' },
    ],
  },
  LC: {
    name: 'Saint Lucia', short: 'Saint Lucia', currency: 'XCD', city: 'castries', wipay: true,
    places: /\b(st\.? lucia|saint lucia|castries|gros islet|vieux fort|soufri[eè]re|rodney bay|micoud|dennery|anse la raye|laborie|choiseul|babonneau)\b/i,
    banks: [
      { id: 'bosl', name: 'Bank of Saint Lucia', url: 'https://www.bankofsaintlucia.com/services/online-banking' },
    ],
    news: [
      { name: 'St. Lucia Times', url: 'https://stluciatimes.com/feed/' },
      { name: 'The Voice', url: 'https://thevoiceslu.com/feed/' },
    ],
  },
  BS: { name: 'The Bahamas', short: 'Bahamas', currency: 'BSD', city: 'nassau', places: /\b(bahamas|nassau|freeport|grand bahama|exuma|eleuthera|abaco|andros)\b/i },
  DO: { name: 'Dominican Republic', short: 'Dominican Republic', currency: 'DOP', city: 'santo-domingo', places: /\b(dominican republic|rep[uú]blica dominicana|santo domingo|santiago|punta cana|la romana|puerto plata)\b/i },
  PR: { name: 'Puerto Rico', short: 'Puerto Rico', currency: 'USD', city: 'san-juan', places: /\b(puerto rico|san juan|ponce|mayag[uü]ez|bayam[oó]n|carolina|caguas)\b/i },
};

// Time zones that point to one country (Windows often reports a nearby
// region instead, so the locale is checked too and people can change it).
const ZONES = {
  'America/Port_of_Spain': 'TT', 'America/Jamaica': 'JM', 'America/Barbados': 'BB', 'America/Guyana': 'GY',
  'America/St_Lucia': 'LC', 'America/Nassau': 'BS', 'America/Santo_Domingo': 'DO', 'America/Puerto_Rico': 'PR',
};

const CHOICES = ['TT', 'JM', 'BB', 'GY', 'LC', 'BS', 'DO', 'PR', 'US', 'CA', 'GB'];

function regionName(code) {
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) || code; } catch (_) { return code; }
}
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The profile for a country code; any valid code works.
function profile(code) {
  const c = String(code || '').toUpperCase();
  const p = PROFILES[c];
  const name = p ? p.name : regionName(c);
  return {
    code: c,
    name,
    short: p ? p.short : name,
    currency: p ? p.currency : ({ US: 'USD', CA: 'CAD', GB: 'GBP' }[c] || null),
    city: p ? p.city : null,
    wipay: !!(p && p.wipay),
    banks: (p && p.banks) || [],
    news: (p && p.news) || [],
    places: p ? p.places : new RegExp(`\\b${escape(name.toLowerCase())}\\b`, 'i'),
    // Words that already name the country (so search doesn't add it again).
    nameRe: c === 'TT' ? /\b(trinidad|tobago|t&t)\b/i
      : c === 'LC' ? /\b(saint|st\.?) lucia\b/i
        : new RegExp(`\\b${escape(name.replace(/^the /i, '').toLowerCase())}\\b`, 'i'),
  };
}

// Windows reports the whole Eastern Caribbean as "SA Western Standard Time"
// (America/La_Paz) and Jamaica as "SA Pacific" (America/Bogota), so for
// those the computer's region decides, and Trinidad and Tobago if it's unset
// or just the United States default.
const SHARED = ['America/La_Paz', 'America/Bogota', 'America/Caracas', 'America/Manaus', 'Etc/GMT+4', 'Etc/GMT+5'];

// Best guess: a Caribbean time zone, then the system's country, then T&T.
function guess(timeZone, localeCountry) {
  if (ZONES[timeZone]) return ZONES[timeZone];
  const lc = String(localeCountry || '').toUpperCase();
  const valid = /^[A-Z]{2}$/.test(lc);
  if (valid && PROFILES[lc]) return lc;
  if (SHARED.includes(timeZone) && (!valid || lc === 'US')) return 'TT';
  if (valid) return lc;
  return 'TT';
}

const isLocal = (text, p) => NEAR.test(text) || p.places.test(text);

module.exports = { PROFILES, CHOICES, ZONES, profile, guess, isLocal, regionName };
