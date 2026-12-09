'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { calc, currency, bible, detect, isQuestion } = require('../src/instant');

test('calculator', () => {
  assert.strictEqual(calc('25*4+10'), 110);
  assert.strictEqual(calc('(2+3) x 4'), 20);
  assert.strictEqual(calc('2^10'), 1024);
  assert.strictEqual(calc('15% * 200'), 30);
  assert.strictEqual(calc('1,200 / 4'), 300);
  assert.strictEqual(calc('hello'), null);
  assert.strictEqual(calc('2+'), null);
  assert.strictEqual(calc('alert(1)'), null);
  assert.strictEqual(detect('42'), null);
});

test('currency', () => {
  assert.deepStrictEqual(currency('100 usd to ttd'), { amount: 100, from: 'USD', to: 'TTD' });
  assert.deepStrictEqual(currency('US$250 in TT'), { amount: 250, from: 'USD', to: 'TTD' });
  assert.deepStrictEqual(currency('500 ttd'), { amount: 500, from: 'TTD', to: 'USD' });
  assert.deepStrictEqual(currency('1,000 jmd to tt$'), { amount: 1000, from: 'JMD', to: 'TTD' });
  assert.strictEqual(currency('$20'), null);
  assert.strictEqual(currency('100 apples'), null);
  assert.strictEqual(currency('iphone 15'), null);
});

test('bible references', () => {
  assert.deepStrictEqual(bible('John 3:16'), { ref: 'John 3:16' });
  assert.deepStrictEqual(bible('1 cor 13'), { ref: '1 Corinthians 13' });
  assert.deepStrictEqual(bible('psalm 23'), { ref: 'Psalms 23' });
  assert.deepStrictEqual(bible('Rom 8:28-30'), { ref: 'Romans 8:28–30' });
  assert.strictEqual(bible('iphone 15'), null);
  assert.strictEqual(bible('route 66'), null);
});

test('detect and questions', () => {
  const cities = [{ id: 'arima', name: 'Arima' }];
  assert.strictEqual(detect('weather arima', cities).city.name, 'Arima');
  assert.deepStrictEqual(detect('weather', cities), { kind: 'weather', city: null });
  assert.strictEqual(detect('arima weather', cities).kind, 'weather');
  assert.strictEqual(detect('book a haircut').kind, 'booking');
  assert.strictEqual(detect('clippers'), null);
  assert.ok(isQuestion('best clippers for fades'));
  assert.ok(isQuestion('how do I register a business in trinidad'));
  assert.ok(!isQuestion('facebook'));
  assert.ok(!isQuestion('republic bank'));
});
