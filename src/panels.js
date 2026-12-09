// The four tab panels: Overview, Analytics, Schedule and Compare.
import React from 'react';
import { money, shortAmount, formatDuration } from './emi.js';
import {
  milestones, tenureOptions, rateOptions, prepayLadder, affordability, maxLoanFor, buildInsights,
} from './analytics.js';
import { YearBars, Timeline, Gauge } from './charts.js';
import { Segmented, cx } from './ui.js';

const { useMemo } = React;
const h = React.createElement;

const monthName = (start, n) => new Date(start.getFullYear(), start.getMonth() + n, 1)
  .toLocaleDateString('en', { month: 'short', year: 'numeric' });

function Legend() {
  return h('div', { className: 'legend' },
    h('span', null, h('i', { className: 'dot dot-principal' }), 'Principal'),
    h('span', null, h('i', { className: 'dot dot-interest' }), 'Interest'));
}

/* ---------------- Overview ---------------- */

export function OverviewPanel({ years, points, currency, month, setMonth, start }) {
  const n = points.length - 1;
  const p = points[month];
  const principal = points[0].balance;
  const when = month === 0 ? 'Loan start' : `EMI ${month}, ${monthName(start, month)}`;
  const repaid = (p.cumPrincipal / principal) * 100;
  const m = (v) => money(v, currency);
  const readout = `${when}. Balance ${m(p.balance)}. Interest paid so far ${m(p.cumInterest)}. ${repaid.toFixed(0)} percent of the principal repaid.`;

  return h('div', { className: 'stack' },
    h('section', { className: 'card', 'aria-labelledby': 'bars-title' },
      h('div', { className: 'card-head' }, h('h2', { id: 'bars-title' }, 'Where the money goes'), h(Legend)),
      h('p', { className: 'lede' }, 'Early years are mostly interest. The balance of each year shifts toward principal.'),
      h('div', { className: 'chart-scroll' }, h(YearBars, { data: years, currency }))),

    h('section', { className: 'card', 'aria-labelledby': 'tl-title' },
      h('div', { className: 'card-head' },
        h('h2', { id: 'tl-title' }, 'Loan timeline'),
        h('div', { className: 'legend' },
          h('span', null, h('i', { className: 'dot dot-principal' }), 'Balance left'),
          h('span', null, h('i', { className: 'dot dot-interest' }), 'Interest paid so far'))),
      h('div', { className: 'chart-scroll' }, h(Timeline, { points, currency, month, onMonth: setMonth })),
      h('input', {
        type: 'range', className: 'scrub', min: 0, max: n, step: 1, value: month,
        'aria-label': 'Scrub through the loan month by month', 'aria-valuetext': readout,
        style: { '--pct': `${(month / n) * 100}%` }, onChange: (e) => setMonth(Number(e.target.value)),
      }),
      h('dl', { className: 'readout' },
        h('div', null, h('dt', null, 'When'), h('dd', null, when)),
        h('div', null, h('dt', null, 'Balance left'), h('dd', null, m(p.balance))),
        h('div', null, h('dt', null, 'Interest paid so far'), h('dd', null, m(p.cumInterest))),
        h('div', null, h('dt', null, 'Principal repaid'), h('dd', null, `${repaid.toFixed(1)}%`)))));
}

/* ---------------- Analytics ---------------- */

function Bar({ value, max, tone }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return h('span', { className: 'bar-cell' },
    h('span', { className: cx('bar-fill', tone) , style: { width: `${pct}%` } }));
}

function Delta({ value, currency, goodWhenNegative = true }) {
  if (Math.abs(value) < 0.5) return h('span', { className: 'muted' }, '—');
  const good = goodWhenNegative ? value < 0 : value > 0;
  return h('span', { className: good ? 'delta good' : 'delta bad' }, `${value > 0 ? '+' : '−'}${money(Math.abs(value), currency)}`);
}

function Kpi({ label, value, note }) {
  return h('div', { className: 'kpi' },
    h('dt', null, label), h('dd', null, value), note && h('p', null, note));
}

export function AnalyticsPanel({ plan, used, amount, rate, months, extra, income, incomeError, currency, start }) {
  const m = (v) => money(v, currency);
  const a = useMemo(() => {
    const ms = milestones(used.rows, amount);
    const tenures = tenureOptions(amount, rate, months);
    const rates = rateOptions(amount, rate, months);
    const ladder = prepayLadder(amount, rate, months, plan.emi, plan);
    const insights = buildInsights({ ms, tenures, rates, rowsCount: used.rows.length, fmt: (v) => money(v, currency) });
    return { ms, tenures, rates, ladder, insights };
  }, [used, plan, amount, rate, months, currency]);

  const { ms, tenures, rates, ladder, insights } = a;
  const curT = tenures.find((t) => t.current);
  const curR = rates.find((r) => r.current);
  const maxTI = Math.max(...tenures.map((t) => t.totalInterest), 1);
  const maxRI = Math.max(...rates.map((r) => r.totalInterest), 1);
  const maxSave = Math.max(...ladder.map((l) => l.savedInterest), 1);

  const aff = income !== undefined && !incomeError ? affordability(plan.emi, income) : null;
  const budget = income !== undefined && !incomeError ? income * 0.4 : null;

  return h('div', { className: 'stack' },
    h('dl', { className: 'kpis' },
      h(Kpi, { label: 'Interest on every 100 borrowed', value: m((used.totalInterest / amount) * 100),
        note: extra > 0 ? 'Including your extra payment' : 'Over the full tenure' }),
      ms.half && h(Kpi, { label: 'Half the principal repaid by', value: formatDuration(ms.half), note: monthName(start, ms.half) }),
      ms.crossover && h(Kpi, { label: 'Principal overtakes interest', value: `EMI ${ms.crossover}`, note: monthName(start, ms.crossover) }),
      used.rows.length > 60 && h(Kpi, { label: 'Interest in the first 5 years', value: `${Math.round(ms.frontShare * 100)}%`, note: 'of all interest paid' })),

    insights.length > 0 && h('section', { className: 'card', 'aria-labelledby': 'ins-title' },
      h('h2', { id: 'ins-title' }, 'What the numbers say'),
      h('ul', { className: 'insights' }, insights.map((t) => h('li', { key: t }, t)))),

    h('section', { className: 'card', 'aria-labelledby': 'aff-title' },
      h('div', { className: 'card-head' },
        h('h2', { id: 'aff-title' }, 'Affordability'),
        aff && h('span', { className: cx('chip', `band-${aff.band.key}`) }, aff.band.label)),
      aff
        ? h(React.Fragment, null,
          h('p', { className: 'lede' },
            `Your EMI of ${m(plan.emi)} is ${aff.ratio.toFixed(1)}% of a ${m(income)} monthly income. Lenders often look for an EMI-to-income ratio under 40 to 50%, but each lender sets its own limit.`),
          h(Gauge, { ratio: aff.ratio, band: aff.band }),
          h('p', { className: 'note' },
            `At 40% of income (${m(budget)} a month), this rate and tenure support a loan of up to ${m(maxLoanFor(budget, rate, months))} (${shortAmount(maxLoanFor(budget, rate, months), currency)}).`))
        : h('p', { className: 'muted' }, incomeError || 'Add your monthly income under “Affordability” on the left to see how this EMI fits.')),

    h('section', { className: 'card', 'aria-labelledby': 'ten-title' },
      h('h2', { id: 'ten-title' }, 'If the tenure changed'),
      h('p', { className: 'lede' }, 'Same loan and rate, without extra payments.'),
      h('div', { className: 'table-scroll', tabIndex: 0, role: 'region', 'aria-label': 'Tenure comparison' },
        h('table', { className: 'bars-table' },
          h('thead', null, h('tr', null, ['Tenure', 'EMI', 'Total interest', 'Interest vs now'].map((t, i) =>
            h('th', { key: t, scope: 'col', className: i === 2 ? '' : i ? 'num' : '' }, t)))),
          h('tbody', null, tenures.map((t) => h('tr', { key: t.months, className: t.current ? 'current' : '' },
            h('th', { scope: 'row' }, formatDuration(t.months), t.current && h('span', { className: 'chip small' }, 'Now')),
            h('td', { className: 'num' }, m(t.emi)),
            h('td', null, h('span', { className: 'bar-wrap' }, h(Bar, { value: t.totalInterest, max: maxTI, tone: 'interest' }), h('span', { className: 'num' }, m(t.totalInterest)))),
            h('td', { className: 'num' }, t.current ? h('span', { className: 'muted' }, '—') : h(Delta, { value: t.totalInterest - curT.totalInterest, currency }))))))),
      ),

    h('section', { className: 'card', 'aria-labelledby': 'rate-title' },
      h('h2', { id: 'rate-title' }, 'If the rate changed'),
      h('p', { className: 'lede' }, 'Same loan and tenure, without extra payments. Useful when you can negotiate or when the rate floats.'),
      h('div', { className: 'table-scroll', tabIndex: 0, role: 'region', 'aria-label': 'Rate comparison' },
        h('table', { className: 'bars-table' },
          h('thead', null, h('tr', null, ['Rate', 'EMI', 'Total interest', 'Interest vs now'].map((t, i) =>
            h('th', { key: t, scope: 'col', className: i === 2 ? '' : i ? 'num' : '' }, t)))),
          h('tbody', null, rates.map((r) => h('tr', { key: r.rate, className: r.current ? 'current' : '' },
            h('th', { scope: 'row' }, `${r.rate}%`, r.current && h('span', { className: 'chip small' }, 'Now')),
            h('td', { className: 'num' }, m(r.emi)),
            h('td', null, h('span', { className: 'bar-wrap' }, h(Bar, { value: r.totalInterest, max: maxRI, tone: 'interest' }), h('span', { className: 'num' }, m(r.totalInterest)))),
            h('td', { className: 'num' }, r.current ? h('span', { className: 'muted' }, '—') : h(Delta, { value: r.totalInterest - curR.totalInterest, currency }))))))),
      ),

    h('section', { className: 'card', 'aria-labelledby': 'pre-title' },
      h('h2', { id: 'pre-title' }, 'If you paid a little extra every month'),
      h('p', { className: 'lede' }, 'Extra amounts are 10%, 25% and 50% of your EMI, added to every payment.'),
      h('div', { className: 'table-scroll', tabIndex: 0, role: 'region', 'aria-label': 'Prepayment comparison' },
        h('table', { className: 'bars-table' },
          h('thead', null, h('tr', null, ['Extra a month', 'Closes in', 'Time saved', 'Interest saved'].map((t, i) =>
            h('th', { key: t, scope: 'col', className: i === 3 ? '' : i ? 'num' : '' }, t)))),
          h('tbody', null, ladder.map((l) => h('tr', { key: l.extra },
            h('th', { scope: 'row' }, l.extra === 0 ? 'None' : m(l.extra)),
            h('td', { className: 'num' }, formatDuration(l.months)),
            h('td', { className: 'num' }, l.savedMonths > 0 ? formatDuration(l.savedMonths) : '—'),
            h('td', null, h('span', { className: 'bar-wrap' }, h(Bar, { value: l.savedInterest, max: maxSave, tone: 'principal' }),
              h('span', { className: 'num' }, l.savedInterest > 0.5 ? m(l.savedInterest) : '—'))))))))));
}

/* ---------------- Schedule ---------------- */

function ScheduleTable({ view, rows, years, currency, hasExtra, start }) {
  const m = (v) => money(v, currency);
  if (view === 'yearly') {
    return h('table', null,
      h('thead', null, h('tr', null, ['Year', 'Principal paid', 'Interest paid', 'Balance'].map((t, i) =>
        h('th', { key: t, scope: 'col', className: i ? 'num' : '' }, t)))),
      h('tbody', null, years.map((y) => h('tr', { key: y.year },
        h('th', { scope: 'row' }, y.year),
        h('td', { className: 'num' }, m(y.principal)),
        h('td', { className: 'num' }, m(y.interest)),
        h('td', { className: 'num' }, m(y.balance))))));
  }
  const cols = ['Month', 'Date', 'Payment', 'Principal', 'Interest', ...(hasExtra ? ['Prepaid'] : []), 'Balance'];
  return h('table', null,
    h('thead', null, h('tr', null, cols.map((t, i) => h('th', { key: t, scope: 'col', className: i > 1 ? 'num' : '' }, t)))),
    h('tbody', null, rows.map((r) => h('tr', { key: r.month },
      h('th', { scope: 'row' }, r.month),
      h('td', null, monthName(start, r.month)),
      h('td', { className: 'num' }, m(r.payment)),
      h('td', { className: 'num' }, m(r.principal)),
      h('td', { className: 'num' }, m(r.interest)),
      hasExtra && h('td', { className: 'num' }, m(r.extra)),
      h('td', { className: 'num' }, m(r.balance))))));
}

export function SchedulePanel({ view, setView, used, years, currency, hasExtra, start, onCopyCsv }) {
  return h('section', { className: 'card', 'aria-labelledby': 'sched-title' },
    h('div', { className: 'card-head' },
      h('h2', { id: 'sched-title' }, 'Repayment schedule'),
      h('div', { className: 'head-actions' },
        h(Segmented, { label: 'Schedule view', value: view, onChange: setView,
          options: [{ value: 'yearly', label: 'Yearly' }, { value: 'monthly', label: 'Monthly' }] }),
        h('button', { type: 'button', className: 'btn small', onClick: onCopyCsv }, 'Copy as CSV'))),
    h('div', { className: 'table-scroll tall', tabIndex: 0, role: 'region', 'aria-label': 'Repayment schedule' },
      h(ScheduleTable, { view, rows: used.rows, years, currency, hasExtra, start })));
}

/* ---------------- Compare ---------------- */

export function ComparePanel({ scenarios, max, cheapest, onLoad, onRemove }) {
  return h('section', { className: 'card', 'aria-labelledby': 'cmp-title' },
    h('div', { className: 'card-head' },
      h('h2', { id: 'cmp-title' }, 'Compare options'),
      h('span', { className: 'hint' }, `${scenarios.length} of ${max} saved`)),
    scenarios.length === 0
      ? h('p', { className: 'muted' }, 'Change the numbers, press “Save to compare”, then try another rate or tenure. Saved options stay in this browser.')
      : h('div', { className: 'table-scroll', tabIndex: 0, role: 'region', 'aria-label': 'Saved scenarios' },
        h('table', { className: 'cmp' },
          h('thead', null, h('tr', null,
            h('th', { scope: 'col' }, ''),
            scenarios.map((s) => h('th', { key: s.id, scope: 'col', className: 'num' }, s.name,
              s.id === cheapest && h('span', { className: 'pill' }, 'Least interest'))))),
          h('tbody', null,
            [
              ['Loan', (s) => money(s.amount, s.currency)],
              ['Rate', (s) => `${s.rate}%`],
              ['Tenure', (s) => formatDuration(s.months)],
              ['Extra / month', (s) => (s.extra > 0 ? money(s.extra, s.currency) : 'None')],
              ['EMI', (s) => money(s.emi, s.currency)],
              ['Total interest', (s) => money(s.totalInterest, s.currency)],
              ['Time to close', (s) => formatDuration(s.duration)],
            ].map(([label, fn]) => h('tr', { key: label },
              h('th', { scope: 'row' }, label),
              scenarios.map((s) => h('td', { key: s.id, className: 'num' }, fn(s))))),
            h('tr', { key: 'actions' },
              h('th', { scope: 'row' }, ''),
              scenarios.map((s) => h('td', { key: s.id, className: 'num' },
                h('button', { type: 'button', className: 'link', onClick: () => onLoad(s) }, 'Load'),
                ' ',
                h('button', { type: 'button', className: 'link danger', onClick: () => onRemove(s.id) }, 'Remove'))))))));
}
