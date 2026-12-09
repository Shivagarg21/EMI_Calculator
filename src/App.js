import React from 'react';
import {
  CURRENCIES, LIMITS, buildSchedule, groupByYear, parseNum, toMonths, validate,
  money, shortAmount, formatDuration,
} from './emi.js';
import { timeline, affordability } from './analytics.js';
import { Field, Slider, Segmented, Mark, cx } from './ui.js';
import { Donut } from './charts.js';
import { OverviewPanel, AnalyticsPanel, SchedulePanel, ComparePanel } from './panels.js';

const { useState, useMemo, useEffect, useRef } = React;
const h = React.createElement;

const STORE_KEY = 'emi-lab:v1';
const MAX_SCENARIOS = 4;
const DEFAULTS = { amount: '2500000', rate: '8.5', tenure: '20', extra: '0', income: '100000' };
const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'compare', label: 'Compare' },
];

// localStorage can be missing or throw (private mode, sandboxed frames), so never trust it.
const store = {
  read() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; }
  },
  write(patch) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ ...store.read(), ...patch })); } catch { /* ignore */ }
  },
};

export default function App({ host, initial = {} }) {
  const saved = useMemo(() => store.read(), []);
  const start = useMemo(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); }, []);

  const [currency, setCurrency] = useState(CURRENCIES[initial.currency] ? initial.currency : (saved.currency || 'INR'));
  const [unit, setUnit] = useState(initial.unit === 'months' ? 'months' : 'years');
  const [raw, setRaw] = useState({
    ...DEFAULTS,
    amount: String(initial.amount ?? DEFAULTS.amount),
    rate: String(initial.rate ?? DEFAULTS.rate),
    tenure: String(initial.tenure ?? DEFAULTS.tenure),
  });
  // Bad starting values (say, from attributes) should show their errors straight away.
  const [touched, setTouched] = useState(() => {
    const t = parseNum(raw.tenure);
    const bad = validate({
      amount: parseNum(raw.amount), rate: parseNum(raw.rate),
      months: Number.isNaN(t) ? NaN : toMonths(t, unit), extra: 0,
    }, currency);
    return Object.keys(bad).length ? { all: true } : {};
  });
  const [theme, setTheme] = useState(['auto', 'light', 'dark'].includes(saved.theme) ? saved.theme : 'auto');
  const [tab, setTab] = useState('overview');
  const [view, setView] = useState('yearly');
  const [scrub, setScrub] = useState(null); // null means "halfway through the loan"
  const [scenarios, setScenarios] = useState(Array.isArray(saved.scenarios) ? saved.scenarios.slice(0, MAX_SCENARIOS) : []);
  const [status, setStatus] = useState('');
  const statusTimer = useRef(0);

  useEffect(() => {
    if (host) host.setAttribute('theme', theme);
    store.write({ theme });
  }, [host, theme]);
  useEffect(() => { store.write({ currency }); }, [currency]);
  useEffect(() => { store.write({ scenarios }); }, [scenarios]);
  useEffect(() => () => clearTimeout(statusTimer.current), []);

  const say = (msg) => {
    setStatus(msg);
    clearTimeout(statusTimer.current);
    statusTimer.current = setTimeout(() => setStatus(''), 3500);
  };

  const set = (field) => (value) => {
    setRaw((r) => ({ ...r, [field]: value }));
    setTouched((t) => ({ ...t, [field]: true })); // show errors as soon as someone edits the field
  };
  const blur = (field) => () => setTouched((t) => ({ ...t, [field]: true }));

  const amount = parseNum(raw.amount);
  const rate = parseNum(raw.rate);
  const tenure = parseNum(raw.tenure);
  const extra = raw.extra.trim() === '' ? 0 : parseNum(raw.extra);
  const income = raw.income.trim() === '' ? undefined : parseNum(raw.income);
  const months = Number.isNaN(tenure) ? NaN : toMonths(tenure, unit);

  const errors = useMemo(
    () => validate({ amount, rate, months, extra, income }, currency),
    [amount, rate, months, extra, income, currency],
  );
  // A bad income should not hide the EMI; it only switches off the affordability section.
  const { income: incomeError, ...loanErrors } = errors;
  const valid = Object.keys(loanErrors).length === 0;
  const shown = (f) => (touched[f] || touched.all ? errors[f] : undefined);

  const plan = useMemo(
    () => (valid ? buildSchedule({ principal: amount, annualRate: rate, months }) : null),
    [valid, amount, rate, months],
  );
  const fast = useMemo(
    () => (valid && extra > 0 ? buildSchedule({ principal: amount, annualRate: rate, months, extra }) : null),
    [valid, amount, rate, months, extra],
  );
  const used = fast || plan;
  const years = useMemo(() => (used ? groupByYear(used.rows) : []), [used]);
  const points = useMemo(() => (used ? timeline(used.rows, amount) : []), [used, amount]);
  const month = used ? Math.min(scrub ?? Math.round(used.months / 2), used.months) : 0;

  const payoff = used
    ? new Date(start.getFullYear(), start.getMonth() + used.months, 1).toLocaleDateString('en', { month: 'long', year: 'numeric' })
    : null;
  const aff = plan && income !== undefined && !incomeError ? affordability(plan.emi, income) : null;

  const m0 = (v) => money(v, currency);

  function switchUnit(next) {
    if (next === unit) return;
    if (!Number.isNaN(tenure)) {
      const inMonths = toMonths(tenure, unit);
      set('tenure')(next === 'months' ? String(inMonths) : String(+(inMonths / 12).toFixed(2)));
    }
    setUnit(next);
  }

  function reset() {
    setRaw({ ...DEFAULTS });
    setUnit('years');
    setTouched({});
    setScrub(null);
  }

  function saveScenario() {
    setTouched((t) => ({ ...t, all: true }));
    if (!plan) return;
    if (scenarios.length >= MAX_SCENARIOS) { say(`You can keep ${MAX_SCENARIOS} options. Remove one first.`); return; }
    setScenarios((list) => [...list, {
      id: Date.now(), name: `Option ${list.length + 1}`,
      amount, rate, months, extra, currency,
      emi: plan.emi, totalInterest: used.totalInterest, totalPaid: used.totalPaid, duration: used.months,
    }]);
    say('Saved. Open the Compare tab to see it.');
  }

  function loadScenario(s) {
    setCurrency(s.currency);
    setUnit('months');
    setRaw((r) => ({ ...r, amount: String(s.amount), rate: String(s.rate), tenure: String(s.months), extra: String(s.extra || 0) }));
    setTouched({});
    setScrub(null);
    say(`Loaded ${s.name}.`);
  }

  async function copy(text, okMsg) {
    try {
      await navigator.clipboard.writeText(text);
      say(okMsg);
    } catch {
      say('Your browser blocked copying here.');
    }
  }

  const summaryText = () => [
    `Loan: ${m0(amount)} at ${rate}% for ${formatDuration(months)}`,
    `Monthly EMI: ${money(plan.emi, currency, 2)}`,
    `Total interest: ${m0(used.totalInterest)}`,
    `Total payment: ${m0(used.totalPaid)}`,
    extra > 0 ? `With ${m0(extra)} extra each month: closes in ${formatDuration(used.months)}` : null,
    aff ? `EMI is ${aff.ratio.toFixed(1)}% of income (${aff.band.label})` : null,
  ].filter(Boolean).join('\n');

  const csvText = () => ['Month,Payment,Principal,Interest,Prepaid,Balance',
    ...used.rows.map((r) => [r.month, r.payment, r.principal, r.interest, r.extra, r.balance]
      .map((n, i) => (i ? n.toFixed(2) : n)).join(','))].join('\n');

  const cheapest = scenarios.length > 1
    ? scenarios.reduce((a, b) => (b.totalInterest < a.totalInterest ? b : a)).id
    : null;

  function onTabKey(e, i) {
    const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const t = TABS[(next + TABS.length) % TABS.length];
    setTab(t.id);
    const el = e.currentTarget.parentElement.querySelector(`#emi-tab-${t.id}`);
    if (el) el.focus();
  }

  /* ---------- sidebar: inputs ---------- */

  const amountEcho = Number.isFinite(amount) && !errors.amount
    ? `${m0(amount)}  ·  ${shortAmount(amount, currency)}` : ' ';

  const inputs = h('section', { className: 'card inputs', 'aria-labelledby': 'inputs-title' },
    h('div', { className: 'card-head tight' },
      h('h2', { id: 'inputs-title' }, 'Your loan'),
      h('button', { type: 'button', className: 'link', onClick: reset }, 'Reset')),

    h('div', { className: 'row-cur' },
      h('label', { htmlFor: 'emi-currency' }, 'Currency'),
      h('select', { id: 'emi-currency', value: currency, onChange: (e) => setCurrency(e.target.value) },
        Object.entries(CURRENCIES).map(([code, c]) => h('option', { key: code, value: code }, c.label)))),

    h(Field, { id: 'emi-amount', label: 'Loan amount', value: raw.amount, onChange: set('amount'), onBlur: blur('amount'),
      error: shown('amount'), prefix: money(0, currency).replace(/[\d.,\s]/g, '') },
      h(Slider, { id: 'emi-amount-range', label: 'Loan amount slider', value: amount, min: 100000, max: 50000000, step: 50000, onChange: set('amount') }),
      h('p', { className: 'echo' }, amountEcho)),

    h(Field, { id: 'emi-rate', label: 'Interest rate (per year)', value: raw.rate, onChange: set('rate'), onBlur: blur('rate'),
      error: shown('rate'), suffix: '%' },
      h(Slider, { id: 'emi-rate-range', label: 'Interest rate slider', value: rate, min: 1, max: 25, step: 0.05, onChange: set('rate') })),

    h(Field, { id: 'emi-tenure', label: 'Tenure', value: raw.tenure, onChange: set('tenure'), onBlur: blur('tenure'),
      error: shown('tenure'), suffix: unit === 'years' ? 'yrs' : 'mo' },
      h(Slider, {
        id: 'emi-tenure-range', label: 'Tenure slider', value: tenure,
        min: unit === 'years' ? 1 : 6, max: unit === 'years' ? 30 : 360, step: 1, onChange: set('tenure'),
      }),
      h('div', { className: 'unit-row' },
        h('span', { className: 'hint' }, 'Count in'),
        h(Segmented, { label: 'Tenure unit', value: unit, onChange: switchUnit,
          options: [{ value: 'years', label: 'Years' }, { value: 'months', label: 'Months' }] }))),

    h('details', { className: 'extra', open: extra > 0 || undefined },
      h('summary', null, 'Pay extra every month'),
      h(Field, { id: 'emi-extra', label: 'Extra payment per month', hint: 'goes straight to principal',
        value: raw.extra, onChange: set('extra'), onBlur: blur('extra'), error: shown('extra') })),

    h('details', { className: 'extra', open: true }, // open by default so the income field is easy to find
      h('summary', null, 'Affordability'),
      h(Field, { id: 'emi-income', label: 'Monthly income', hint: 'optional',
        value: raw.income, onChange: set('income'), onBlur: blur('income'), error: shown('income') })));

  /* ---------- hero: the answer ---------- */

  const hero = !plan
    ? h('section', { className: 'hero empty', 'aria-labelledby': 'hero-title' },
      h('h2', { id: 'hero-title', className: 'hero-label' }, 'Monthly EMI'),
      h('p', { className: 'big' }, '—'),
      h('p', { className: 'sub' }, 'Fix the highlighted fields and your EMI will appear here.'))
    : h('section', { className: 'hero', 'aria-labelledby': 'hero-title' },
      h('div', { className: 'hero-main' },
        h('div', null,
          h('h2', { id: 'hero-title', className: 'hero-label' }, 'Your monthly EMI'),
          h('p', { className: 'big', 'aria-live': 'polite' }, money(plan.emi, currency, 0)),
          h('p', { className: 'sub' }, `${money(plan.emi, currency, 2)} exactly, for ${formatDuration(months)}`),
          aff && h('p', { className: cx('chip', 'on-hero', `band-${aff.band.key}`) },
            `${aff.ratio.toFixed(1)}% of income · ${aff.band.label}`)),
        h(Donut, { principal: amount, interest: used.totalInterest })),

      h('dl', { className: 'hero-stats' },
        h('div', null, h('dt', null, h('i', { className: 'dot dot-interest' }), 'Total interest'), h('dd', null, m0(used.totalInterest))),
        h('div', null, h('dt', null, h('i', { className: 'dot dot-principal' }), 'Principal'), h('dd', null, m0(amount))),
        h('div', null, h('dt', null, 'Total payment'), h('dd', null, m0(used.totalPaid))),
        h('div', null, h('dt', null, 'Debt-free by'), h('dd', null, payoff))),

      fast && h('div', { className: 'win', role: 'status' },
        h('strong', null, `Extra ${m0(extra)} a month saves ${m0(plan.totalInterest - fast.totalInterest)}`),
        h('span', null, `The loan closes ${formatDuration(plan.months - fast.months)} sooner, after ${formatDuration(fast.months)}.`)),

      h('div', { className: 'actions' },
        h('button', { type: 'button', className: 'btn solid', onClick: saveScenario }, 'Save to compare'),
        h('button', { type: 'button', className: 'btn ghost', onClick: () => copy(summaryText(), 'Summary copied.') }, 'Copy summary')));

  /* ---------- tabs ---------- */

  const tabBar = h('div', { className: 'tabs', role: 'tablist', 'aria-label': 'Loan details' },
    TABS.map((t, i) => h('button', {
      key: t.id, id: `emi-tab-${t.id}`, type: 'button', role: 'tab',
      'aria-selected': String(tab === t.id), 'aria-controls': `emi-panel-${t.id}`,
      tabIndex: tab === t.id ? 0 : -1, className: tab === t.id ? 'on' : '',
      onClick: () => setTab(t.id), onKeyDown: (e) => onTabKey(e, i),
    }, t.label, t.id === 'compare' && scenarios.length > 0 && h('span', { className: 'count' }, scenarios.length))));

  let panel;
  if (tab === 'compare') {
    panel = h(ComparePanel, { scenarios, max: MAX_SCENARIOS, cheapest, onLoad: loadScenario,
      onRemove: (id) => setScenarios((l) => l.filter((x) => x.id !== id)) });
  } else if (!plan) {
    panel = h('section', { className: 'card' }, h('p', { className: 'muted' }, 'Enter valid loan details on the left to see this section.'));
  } else if (tab === 'overview') {
    panel = h(OverviewPanel, { years, points, currency, month, setMonth: setScrub, start });
  } else if (tab === 'analytics') {
    panel = h(AnalyticsPanel, { plan, used, amount, rate, months, extra, income, incomeError, currency, start });
  } else {
    panel = h(SchedulePanel, { view, setView, used, years, currency, hasExtra: !!fast, start,
      onCopyCsv: () => copy(csvText(), 'Schedule copied as CSV.') });
  }

  return h('div', { className: 'emi' },
    h('header', { className: 'top' },
      h('div', { className: 'brand' },
        h(Mark),
        h('div', null,
          h('p', { className: 'wordmark' }, 'EMI Lab'),
          h('p', { className: 'byline' }, 'Prepared for ', h('strong', null, 'Credit Samadhaan')))),
      h('button', { type: 'button', className: 'btn small ghost-line',
        onClick: () => setTheme(theme === 'auto' ? 'light' : theme === 'light' ? 'dark' : 'auto'),
        'aria-label': `Theme: ${theme}. Press to change.` }, `Theme: ${theme}`)),

    h('div', { className: 'intro' },
      h('h1', null, 'What will this loan really cost?'),
      h('p', null, 'Work out your EMI, see where every rupee goes, and test what a shorter tenure, a lower rate or a small extra payment would change.')),

    h('div', { className: 'layout' },
      h('aside', { className: 'side' }, inputs),
      h('div', { className: 'main' },
        hero,
        tabBar,
        h('div', { id: `emi-panel-${tab}`, role: 'tabpanel', 'aria-labelledby': `emi-tab-${tab}`, tabIndex: -1, className: 'panel' }, panel))),

    h('p', { className: 'toast', role: 'status', 'aria-live': 'polite' }, status),
    h('footer', { className: 'foot' },
      h('p', null, h('strong', null, 'Built for Credit Samadhaan'), ' as a sample task. Estimates only: lenders may round the EMI, add fees or reset floating rates, and their figures decide.'),
      h('p', null, `Method: reducing balance, monthly compounding. Limits: ${money(LIMITS.amount.min, currency)} to ${money(LIMITS.amount.max, currency)}, rate up to ${LIMITS.rate.max}%, tenure up to 50 years.`)));
}
