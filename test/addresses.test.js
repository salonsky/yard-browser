'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { readFromDb, merge, summary } = require('../src/addresses');

const initSql = require(path.join(__dirname, '..', 'node_modules', 'sql.js', 'dist', 'sql-wasm.js'));

test('reads addresses from the current Chrome schema', async () => {
  const SQL = await initSql();
  const db = new SQL.Database();
  db.run('CREATE TABLE addresses (guid TEXT, use_count INTEGER)');
  db.run('CREATE TABLE address_type_tokens (guid TEXT, type INTEGER, value TEXT, verification_status INTEGER)');
  const add = (g, t, v) => db.run('INSERT INTO address_type_tokens VALUES (?, ?, ?, 0)', [g, t, v]);
  add('g1', 7, 'Stetson Pollard'); add('g1', 77, '12 Queen St\nApt 2'); add('g1', 33, 'Arima');
  add('g1', 36, 'TT'); add('g1', 14, '+1 868 555 0100'); add('g1', 9, 'shop@example.tt'); add('g1', 60, 'Haircuts by Stetson');
  const list = readFromDb(db);
  assert.deepStrictEqual(list, [{
    name: 'Stetson Pollard', organization: 'Haircuts by Stetson', line1: '12 Queen St', line2: 'Apt 2',
    city: 'Arima', state: '', zip: '', country: 'TT', phone: '+1 868 555 0100', email: 'shop@example.tt',
  }]);
  assert.strictEqual(summary(list[0]), 'Stetson Pollard, 12 Queen St, Arima');
});

test('reads the older autofill_profiles schema', async () => {
  const SQL = await initSql();
  const db = new SQL.Database();
  db.run('CREATE TABLE autofill_profiles (guid TEXT, company_name TEXT, street_address TEXT, city TEXT, state TEXT, zipcode TEXT, country_code TEXT)');
  db.run('CREATE TABLE autofill_profile_names (guid TEXT, first_name TEXT, last_name TEXT, full_name TEXT)');
  db.run('CREATE TABLE autofill_profile_emails (guid TEXT, email TEXT)');
  db.run("INSERT INTO autofill_profiles VALUES ('p', '', '5 Main Rd', 'San Fernando', '', '', 'TT')");
  db.run("INSERT INTO autofill_profile_names VALUES ('p', 'Ann', 'Lee', '')");
  db.run("INSERT INTO autofill_profile_emails VALUES ('p', 'ann@x.tt')");
  const [a] = readFromDb(db);
  assert.strictEqual(a.name, 'Ann Lee');
  assert.strictEqual(a.city, 'San Fernando');
  assert.strictEqual(a.email, 'ann@x.tt');
});

test('merge skips duplicates and empty addresses', () => {
  const list = [];
  assert.strictEqual(merge(list, [{ name: 'A', city: 'Arima' }, { name: 'a', city: 'arima' }, {}]), 1);
  assert.strictEqual(list.length, 1);
  assert.ok(list[0].id);
});
