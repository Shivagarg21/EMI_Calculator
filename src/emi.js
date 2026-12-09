// Pure loan maths and formatting helpers. No React, no DOM, so it is easy to test.

export const LIMITS = {
  amount: { min: 1000, max: 1_000_000_000 },
  rate: { min: 0, max: 50 },
  months: { min: 1, max: 600 }, // 50 years
};

export const CURRENCIES = {
  INR: { locale: 'en-IN', label: 'INR  ₹' },
  USD: { locale: 'en-US', label: 'USD  $' },
  EUR: { locale: 'en-IE', label: 'EUR  €' },
  GBP: { locale: 'en-GB', label: 'GBP  £' },
};

/** Standard reducing-balance EMI: P * r * (1+r)^n / ((1+r)^n - 1) */
export function calcEmi(principal, annualRate, months) {
  const r = annualRate / 1200;
  if (r === 0) return principal / months; // interest-free loan
  const growth = Math.pow(1 + r, months);
  return (principal * r * growth) / (growth - 1);
}

/**
 * Month-by-month schedule. `extra` is an optional prepayment added to every
 * EMI; it goes straight against the principal, so the loan closes sooner.
 */
export function buildSchedule({ principal, annualRate, months, extra = 0 }) {
  const r = annualRate / 1200;
  const emi = calcEmi(principal, annualRate, months);
  const rows = [];
  let balance = principal;
  let totalInterest = 0;

  for (let m = 1; m <= months && balance > 0.005; m++) {
    const interest = balance * r;
    let princ = Math.min(emi - interest, balance);
    if (m === months) princ = balance; // soak up floating point dust on the last scheduled month
    const prepaid = Math.max(0, Math.min(extra, balance - princ));
    balance -= princ + prepaid;
    if (balance < 0.005) balance = 0;
    totalInterest += interest;
    rows.push({
      month: m,
      interest,
      principal: princ,
      extra: prepaid,
      payment: interest + princ + prepaid,
      balance,
    });
  }

  return {
    emi,
    rows,
    months: rows.length,
    totalInterest,
    totalPaid: principal + totalInterest,
  };
}

/** Roll monthly rows up into loan years (Year 1 = months 1-12, and so on). */
export function groupByYear(rows) {
  const years = [];
  for (const row of rows) {
    const idx = Math.ceil(row.month / 12) - 1;
    if (!years[idx]) years[idx] = { year: idx + 1, principal: 0, interest: 0, balance: 0 };
    const y = years[idx];
    y.principal += row.principal + row.extra;
    y.interest += row.interest;
    y.balance = row.balance;
  }
  return years;
}

/** "25,00,000" or "2.5e6" or " 25 00 000 " -> number. Anything else -> NaN. */
export function parseNum(text) {
  const s = String(text ?? '').replace(/[,\s_]/g, '');
  if (s === '' || !/^\d*\.?\d*$/.test(s)) return NaN;
  return Number(s);
}

export function toMonths(tenure, unit) {
  return unit === 'years' ? Math.round(tenure * 12) : Math.round(tenure);
}

export function money(value, currency = 'INR', digits = 0) {
  const { locale } = CURRENCIES[currency] ?? CURRENCIES.INR;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

const trim = (n) => String(+n.toFixed(2));

/** Friendly reading of an amount: "25 Lakh", "1.2 Crore", "$2.5M". */
export function shortAmount(value, currency = 'INR') {
  if (!Number.isFinite(value)) return '';
  if (currency === 'INR') {
    if (value >= 1e7) return `${trim(value / 1e7)} Crore`;
    if (value >= 1e5) return `${trim(value / 1e5)} Lakh`;
    if (value >= 1e3) return `${trim(value / 1e3)} Thousand`;
    return String(value);
  }
  return new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
    notation: 'compact',
    maximumFractionDigits: 2,
  }).format(value);
}

/** Compact label for chart axes. */
export function axisLabel(value, currency = 'INR') {
  if (currency === 'INR') {
    if (value >= 1e7) return `${trim(value / 1e7)}Cr`;
    if (value >= 1e5) return `${trim(value / 1e5)}L`;
    if (value >= 1e3) return `${trim(value / 1e3)}K`;
    return String(Math.round(value));
  }
  return new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

/** Round a chart maximum up to 1, 2, 2.5, 5 or 10 times a power of ten. */
export function niceMax(value) {
  if (!(value > 0)) return 1;
  const mag = Math.pow(10, Math.floor(Math.log10(value)));
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (step * mag >= value) return step * mag;
  }
  return 10 * mag;
}

export function formatDuration(months) {
  const y = Math.floor(months / 12);
  const m = months % 12;
  const parts = [];
  if (y) parts.push(`${y} yr${y > 1 ? 's' : ''}`);
  if (m) parts.push(`${m} mo`);
  return parts.join(' ') || '0 mo';
}

/**
 * Returns { field: message } for anything wrong. `v` holds already-parsed
 * numbers (NaN when the input is empty or unreadable). Empty extra is fine.
 */
export function validate(v, currency = 'INR') {
  const errors = {};
  const { amount, rate, months, extra, income } = v; // income is optional: undefined means "skip"

  if (Number.isNaN(amount)) errors.amount = 'Enter the loan amount as a number.';
  else if (amount < LIMITS.amount.min) errors.amount = `Loan amount must be at least ${money(LIMITS.amount.min, currency)}.`;
  else if (amount > LIMITS.amount.max) errors.amount = `Loan amount can be at most ${money(LIMITS.amount.max, currency)}.`;

  if (Number.isNaN(rate)) errors.rate = 'Enter the yearly interest rate, for example 8.5.';
  else if (rate < LIMITS.rate.min || rate > LIMITS.rate.max) errors.rate = `Interest rate must be between ${LIMITS.rate.min}% and ${LIMITS.rate.max}%.`;

  if (Number.isNaN(months)) errors.tenure = 'Enter how long you will repay the loan.';
  else if (months < LIMITS.months.min) errors.tenure = 'Tenure must be at least 1 month.';
  else if (months > LIMITS.months.max) errors.tenure = 'Tenure can be at most 50 years (600 months).';

  if (Number.isNaN(extra)) errors.extra = 'Enter an amount, or leave it at 0.';
  else if (!errors.amount && extra > amount) errors.extra = 'Extra payment cannot be more than the loan amount.';

  if (income !== undefined && (Number.isNaN(income) || income < 1)) {
    errors.income = 'Enter your monthly income as a positive number, or clear the field to skip.';
  }

  return errors;
}
