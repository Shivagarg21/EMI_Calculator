import test from 'node:test';
import assert from 'node:assert/strict';
import { calcEmi, buildSchedule, validate, money } from '../src/emi.js';
import {
  timeline, milestones, tenureOptions, rateOptions, prepayLadder, affordability, maxLoanFor, buildInsights,
} from '../src/analytics.js';

const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);
const P = 2_500_000, R = 8.5, N = 240;
const plan = buildSchedule({ principal: P, annualRate: R, months: N });

test('timeline starts at the full balance and ends at zero', () => {
  const t = timeline(plan.rows, P);
  assert.equal(t.length, N + 1);
  assert.equal(t[0].balance, P);
  assert.equal(t.at(-1).balance, 0);
  near(t.at(-1).cumPrincipal, P, 0.001);
  near(t.at(-1).cumInterest, plan.totalInterest, 0.001);
});

test('milestones: crossover, half-way point and front-loading', () => {
  const ms = milestones(plan.rows, P);
  // Independent check from the closed-form balance: B_k = P(1+r)^k - EMI((1+r)^k - 1)/r.
  // Principal beats interest at month m when B_(m-1) * r < EMI / 2.
  const r = R / 1200;
  const bal = (k) => P * Math.pow(1 + r, k) - plan.emi * (Math.pow(1 + r, k) - 1) / r;
  let expected = 1;
  while (bal(expected - 1) * r >= plan.emi / 2) expected++;
  assert.equal(ms.crossover, expected);
  assert.ok(ms.half > ms.crossover);
  near(ms.frontShare, 0.371236, 0.0001); // value from an independent Python run
  // Check the crossover by hand: the month before must still be interest-heavy
  const before = plan.rows[ms.crossover - 2];
  assert.ok(before.principal <= before.interest);
  assert.ok(plan.rows[ms.crossover - 1].principal > plan.rows[ms.crossover - 1].interest);
});

test('tenure options: shorter tenure means higher EMI and less interest', () => {
  const t = tenureOptions(P, R, N);
  assert.equal(t.filter((x) => x.current).length, 1);
  for (let i = 1; i < t.length; i++) {
    assert.ok(t[i].emi < t[i - 1].emi);
    assert.ok(t[i].totalInterest > t[i - 1].totalInterest);
  }
  const cur = t.find((x) => x.current);
  near(cur.totalInterest, plan.totalInterest, 0.5);
});

test('tenure options collapse duplicates on very short loans', () => {
  const t = tenureOptions(50_000, 10, 2);
  assert.equal(new Set(t.map((x) => x.months)).size, t.length);
});

test('rate options skip anything outside 0 to 50 and mark the current rate', () => {
  const r = rateOptions(P, 1, N);
  assert.ok(r.every((x) => x.rate >= 0 && x.rate <= 50));
  assert.equal(r.filter((x) => x.current).length, 1);
  const hi = rateOptions(P, 49.5, N);
  assert.ok(hi.every((x) => x.rate <= 50));
});

test('prepay ladder saves more with bigger extras', () => {
  const l = prepayLadder(P, R, N, plan.emi, plan);
  assert.equal(l[0].savedInterest, 0);
  for (let i = 1; i < l.length; i++) {
    assert.ok(l[i].savedInterest > l[i - 1].savedInterest);
    assert.ok(l[i].savedMonths > l[i - 1].savedMonths);
  }
});

test('affordability bands', () => {
  assert.equal(affordability(20_000, 100_000).band.key, 'comfortable');
  assert.equal(affordability(35_000, 100_000).band.key, 'manageable');
  assert.equal(affordability(45_000, 100_000).band.key, 'tight');
  assert.equal(affordability(60_000, 100_000).band.key, 'stretched');
  assert.equal(affordability(30_000, 100_000).band.key, 'comfortable'); // boundary belongs to the lower band
});

test('maxLoanFor is the inverse of calcEmi', () => {
  const budget = 40_000;
  const loan = maxLoanFor(budget, R, N);
  near(calcEmi(loan, R, N), budget, 0.001);
  assert.equal(maxLoanFor(1000, 0, 12), 12_000);
});

test('income validation is optional but strict when given', () => {
  const base = { amount: P, rate: R, months: N, extra: 0 };
  assert.deepEqual(validate({ ...base, income: undefined }), {});
  assert.deepEqual(validate({ ...base, income: 100_000 }), {});
  assert.ok(validate({ ...base, income: NaN }).income);
  assert.ok(validate({ ...base, income: 0 }).income);
});

test('insights read correctly and use real numbers', () => {
  const ms = milestones(plan.rows, P);
  const tenures = tenureOptions(P, R, N);
  const rates = rateOptions(P, R, N);
  const lines = buildInsights({ ms, tenures, rates, rowsCount: plan.rows.length, fmt: (v) => money(v, 'INR') });
  assert.ok(lines.length >= 3);
  assert.ok(lines.every((l) => !/NaN|undefined|Infinity/.test(l)), lines.join('\n'));
  assert.ok(lines.some((l) => l.includes('first 5 years')));
});
