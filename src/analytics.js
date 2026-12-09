// Pure analytics built on top of emi.js. Everything here feeds the Analytics tab.

import { calcEmi, buildSchedule, LIMITS, formatDuration } from './emi.js';

/** Balance and running totals at the end of every month, starting at month 0. */
export function timeline(rows, principal) {
  const out = [{ month: 0, balance: principal, cumInterest: 0, cumPrincipal: 0 }];
  let cumInterest = 0;
  let cumPrincipal = 0;
  for (const r of rows) {
    cumInterest += r.interest;
    cumPrincipal += r.principal + r.extra;
    out.push({ month: r.month, balance: r.balance, cumInterest, cumPrincipal });
  }
  return out;
}

/** Turning points in the loan, plus how front-loaded the interest is. */
export function milestones(rows, principal) {
  const FRONT = 60;
  let crossover = null; // first month where more than half of the payment is principal
  let half = null; // first month where half the principal has been repaid
  let repaid = 0;
  let front = 0;
  let total = 0;
  for (const r of rows) {
    repaid += r.principal + r.extra;
    total += r.interest;
    if (r.month <= FRONT) front += r.interest;
    if (crossover === null && r.principal + r.extra > r.interest) crossover = r.month;
    if (half === null && repaid >= principal / 2) half = r.month;
  }
  return {
    crossover,
    half,
    frontMonths: Math.min(FRONT, rows.length),
    frontShare: total > 0 ? front / total : 0,
  };
}

/** What if the tenure were shorter or longer? Same loan, same rate. */
export function tenureOptions(principal, rate, months) {
  const seen = new Map();
  for (const f of [0.5, 0.75, 1, 1.25, 1.5]) {
    const m = Math.min(LIMITS.months.max, Math.max(1, Math.round(months * f)));
    if (seen.has(m)) continue;
    const emi = calcEmi(principal, rate, m);
    seen.set(m, { months: m, emi, totalInterest: Math.max(0, emi * m - principal), current: m === months });
  }
  return [...seen.values()].sort((a, b) => a.months - b.months);
}

/** What if the rate moved up or down? Same loan, same tenure. */
export function rateOptions(principal, rate, months) {
  const out = [];
  for (const d of [-2, -1, -0.5, 0, 0.5, 1, 2]) {
    const r = +(rate + d).toFixed(2);
    if (r < LIMITS.rate.min || r > LIMITS.rate.max) continue;
    const emi = calcEmi(principal, r, months);
    out.push({ rate: r, delta: d, emi, totalInterest: Math.max(0, emi * months - principal), current: d === 0 });
  }
  return out;
}

/** Four prepayment levels: none, 10%, 25% and 50% of the EMI on top of it every month. */
export function prepayLadder(principal, rate, months, emi, base) {
  const step = emi >= 1000 ? 100 : 1;
  return [0, 0.1, 0.25, 0.5].map((f) => {
    const extra = f === 0 ? 0 : Math.max(step, Math.round((emi * f) / step) * step);
    const s = f === 0 ? base : buildSchedule({ principal, annualRate: rate, months, extra });
    return {
      extra,
      months: s.months,
      totalInterest: s.totalInterest,
      savedInterest: base.totalInterest - s.totalInterest,
      savedMonths: base.months - s.months,
    };
  });
}

/** EMI as a share of monthly income (often called FOIR or DTI), with a plain-language band. */
export const BANDS = [
  { max: 30, key: 'comfortable', label: 'Comfortable' },
  { max: 40, key: 'manageable', label: 'Manageable' },
  { max: 50, key: 'tight', label: 'Tight' },
  { max: Infinity, key: 'stretched', label: 'Stretched' },
];

export function affordability(emi, income) {
  const ratio = (emi / income) * 100;
  return { ratio, band: BANDS.find((b) => ratio <= b.max) };
}

/** The biggest loan a given monthly EMI budget can carry. Inverse of calcEmi. */
export function maxLoanFor(emiBudget, annualRate, months) {
  const r = annualRate / 1200;
  if (r === 0) return emiBudget * months;
  const g = Math.pow(1 + r, months);
  return (emiBudget * (g - 1)) / (r * g);
}

/** Short, factual sentences drawn from the numbers above. `fmt` formats a money value. */
export function buildInsights({ ms, tenures, rates, rowsCount, fmt }) {
  const out = [];
  if (rowsCount > 60) {
    out.push(`The first ${ms.frontMonths / 12} years carry ${Math.round(ms.frontShare * 100)}% of all the interest you will pay, so early prepayments save the most.`);
  }
  if (ms.crossover) {
    out.push(ms.crossover === 1
      ? 'From the first EMI, more than half of every payment goes to principal.'
      : `From month ${ms.crossover}, more than half of each EMI goes to principal instead of interest.`);
  }
  const i = tenures.findIndex((t) => t.current);
  if (i > 0) {
    const shorter = tenures[i - 1];
    const cur = tenures[i];
    out.push(`Repaying in ${formatDuration(shorter.months)} instead of ${formatDuration(cur.months)} raises the EMI by ${fmt(shorter.emi - cur.emi)} and saves ${fmt(cur.totalInterest - shorter.totalInterest)} in interest.`);
  }
  const down = rates.find((r) => r.delta === -1);
  const up = rates.find((r) => r.delta === 1);
  const cur = rates.find((r) => r.current);
  if (down && cur) out.push(`A rate 1 point lower (${down.rate}%) would save ${fmt(cur.totalInterest - down.totalInterest)} in interest.`);
  else if (up && cur) out.push(`A rate 1 point higher (${up.rate}%) would cost ${fmt(up.totalInterest - cur.totalInterest)} more in interest.`);
  return out;
}
