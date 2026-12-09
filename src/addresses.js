'use strict';
// Saved addresses: reading Chrome's, keeping Yard's own, and matching the
// fields of address forms on websites.

const FIELDS = ['name', 'organization', 'line1', 'line2', 'city', 'state', 'zip', 'country', 'phone', 'email'];

function clean(a) {
  const out = {};
  for (const f of FIELDS) out[f] = String((a && a[f]) || '').trim().slice(0, 200);
  return out;
}

const isEmpty = (a) => FIELDS.every((f) => !a[f]);
const sameAddress = (a, b) => FIELDS.every((f) => (a[f] || '').toLowerCase() === (b[f] || '').toLowerCase());

function summary(a) {
  return [a.name, a.line1, a.city].filter(Boolean).join(', ') || a.email || a.phone || 'Address';
}

// Chromium's field type numbers (components/autofill/core/browser/field_types.h).
const TYPE = {
  3: 'first', 5: 'last', 7: 'name', 9: 'email', 14: 'phone',
  30: 'line1', 31: 'line2', 33: 'city', 34: 'state', 35: 'zip', 36: 'country',
  60: 'organization', 77: 'street',
};

function fromTokens(rows) {
  // rows: [{ guid, type, value }]
  const by = new Map();
  for (const r of rows) {
    const key = TYPE[r.type];
    if (!key || !r.value) continue;
    if (!by.has(r.guid)) by.set(r.guid, {});
    by.get(r.guid)[key] = String(r.value);
  }
  return [...by.values()].map((t) => {
    const lines = String(t.street || '').split(/\r?\n/);
    return clean({
      name: t.name || [t.first, t.last].filter(Boolean).join(' '),
      organization: t.organization,
      line1: t.line1 || lines[0],
      line2: t.line2 || lines.slice(1).join(', '),
      city: t.city,
      state: t.state,
      zip: t.zip,
      country: t.country,
      phone: t.phone,
      email: t.email,
    });
  });
}

// Reads a copy of Chrome's "Web Data" database with sql.js. Chrome has
// stored addresses three ways over the years; any that exist are read.
function readFromDb(db) {
  const tables = new Set();
  const t = db.exec("SELECT name FROM sqlite_master WHERE type = 'table'");
  if (t[0]) for (const [name] of t[0].values) tables.add(name);
  const rows = (sql) => {
    const r = db.exec(sql);
    return r[0] ? r[0].values : [];
  };
  let out = [];
  for (const table of ['addresses', 'local_addresses']) {
    const tokens = `${table === 'addresses' ? 'address' : 'local_addresses'}_type_tokens`;
    if (tables.has(tokens)) {
      out = out.concat(fromTokens(rows(`SELECT guid, type, value FROM ${tokens}`).map(([guid, type, value]) => ({ guid, type, value }))));
    }
  }
  if (!out.length && tables.has('autofill_profiles')) {
    const pick = (table, col) => {
      const m = new Map();
      if (tables.has(table)) for (const [guid, v] of rows(`SELECT guid, ${col} FROM ${table}`)) if (v && !m.has(guid)) m.set(guid, v);
      return m;
    };
    const names = tables.has('autofill_profile_names')
      ? new Map(rows('SELECT guid, first_name, last_name, full_name FROM autofill_profile_names')
        .map(([g, f, l, full]) => [g, full || [f, l].filter(Boolean).join(' ')]))
      : new Map();
    const emails = pick('autofill_profile_emails', 'email');
    const phones = pick('autofill_profile_phones', 'number');
    for (const [guid, company, street, city, state, zip, country] of
      rows('SELECT guid, company_name, street_address, city, state, zipcode, country_code FROM autofill_profiles')) {
      const lines = String(street || '').split(/\r?\n/);
      out.push(clean({
        name: names.get(guid), organization: company, line1: lines[0], line2: lines.slice(1).join(', '),
        city, state, zip, country, phone: phones.get(guid), email: emails.get(guid),
      }));
    }
  }
  return out.filter((a) => !isEmpty(a));
}

// Adds addresses that aren't already saved. Returns how many were new.
function merge(list, incoming) {
  let added = 0;
  for (const raw of incoming) {
    const a = clean(raw);
    if (isEmpty(a) || list.some((b) => sameAddress(a, b))) continue;
    list.push({ id: `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, ...a });
    added += 1;
  }
  return added;
}

module.exports = { FIELDS, clean, isEmpty, summary, fromTokens, readFromDb, merge };
