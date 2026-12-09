import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calcEmi, buildSchedule, groupByYear, parseNum, toMonths, validate, niceMax, shortAmount, formatDuration, money,
} from '../src/emi.js';

const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test('EMI matches a known reference (10 lakh, 10%, 10 years)', () => {
  near(calcEmi(1_000_000, 10, 120), 13215.07, 0.01);
});

test('EMI for a 0% loan is a plain split', () => {
  assert.equal(calcEmi(1200, 0, 12), 100);
});

test('schedule repays the principal exactly and ends at zero', () => {
  const s = buildSchedule({ principal: 2_500_000, annualRate: 8.5, months: 240 });
  assert.equal(s.rows.length, 240);
  near(s.rows.reduce((a, r) => a + r.principal, 0), 2_500_000, 0.001);
  assert.equal(s.rows.at(-1).balance, 0);
  near(s.totalInterest, s.emi * 240 - 2_500_000, 0.5);
});

test('prepayment shortens the loan and saves interest', () => {
  const base = buildSchedule({ principal: 2_500_000, annualRate: 8.5, months: 240 });
  const fast = buildSchedule({ principal: 2_500_000, annualRate: 8.5, months: 240, extra: 5000 });
  assert.ok(fast.months < base.months);
  assert.ok(fast.totalInterest < base.totalInterest);
  near(fast.rows.reduce((a, r) => a + r.principal + r.extra, 0), 2_500_000, 0.001);
  assert.equal(fast.rows.at(-1).balance, 0);
});

test('huge prepayment closes the loan in one month without negative balances', () => {
  const s = buildSchedule({ principal: 100_000, annualRate: 12, months: 60, extra: 1_000_000 });
  assert.equal(s.rows.length, 1);
  assert.ok(s.rows.every((r) => r.balance >= 0));
});

test('yearly grouping adds up to the monthly rows', () => {
  const s = buildSchedule({ principal: 500_000, annualRate: 9, months: 30 });
  const years = groupByYear(s.rows);
  assert.equal(years.length, 3);
  near(years.reduce((a, y) => a + y.interest, 0), s.totalInterest, 0.001);
  assert.equal(years.at(-1).balance, 0);
});

test('parseNum accepts Indian grouping and rejects junk', () => {
  assert.equal(parseNum('25,00,000'), 2_500_000);
  assert.equal(parseNum(' 8.5 '), 8.5);
  assert.ok(Number.isNaN(parseNum('')));
  assert.ok(Number.isNaN(parseNum('abc')));
  assert.ok(Number.isNaN(parseNum('1e5')));
  assert.ok(Number.isNaN(parseNum('-5')));
  assert.ok(Number.isNaN(parseNum('.')));
});

test('toMonths handles both units', () => {
  assert.equal(toMonths(20, 'years'), 240);
  assert.equal(toMonths(1.5, 'years'), 18);
  assert.equal(toMonths(18, 'months'), 18);
});

test('validate flags each bad field and passes good input', () => {
  assert.deepEqual(validate({ amount: 2_500_000, rate: 8.5, months: 240, extra: 0 }), {});
  const bad = validate({ amount: 10, rate: 99, months: 0, extra: NaN });
  assert.deepEqual(Object.keys(bad).sort(), ['amount', 'extra', 'rate', 'tenure']);
  assert.ok(validate({ amount: NaN, rate: 5, months: 12, extra: 0 }).amount);
  assert.ok(validate({ amount: 5000, rate: 5, months: 601, extra: 0 }).tenure);
  assert.ok(validate({ amount: 5000, rate: 5, months: 12, extra: 6000 }).extra);
  assert.deepEqual(validate({ amount: 5000, rate: 0, months: 12, extra: 0 }), {}); // 0% is allowed
});

test('formatting helpers', () => {
  assert.equal(niceMax(137), 200);
  assert.equal(niceMax(2_300_000), 2_500_000);
  assert.equal(shortAmount(2_500_000, 'INR'), '25 Lakh');
  assert.equal(shortAmount(12_000_000, 'INR'), '1.2 Crore');
  assert.equal(formatDuration(52), '4 yrs 4 mo');
  assert.equal(money(2500000, 'INR'), '₹25,00,000');
  assert.equal(money(2500000, 'USD'), '$2,500,000');
});
