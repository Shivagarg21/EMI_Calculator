// Hand-drawn SVG charts. No chart library, so there is nothing extra to load.
import React from 'react';
import { axisLabel, niceMax, money } from './emi.js';
import { clamp } from './ui.js';

const h = React.createElement;

export function Donut({ principal, interest }) {
  const share = (interest / (principal + interest)) * 100;
  return h('svg', { className: 'donut', viewBox: '0 0 42 42', role: 'img',
    'aria-label': `Interest is ${share.toFixed(1)} percent of everything you repay` },
    h('circle', { className: 'ring-principal', cx: 21, cy: 21, r: 15.9155, fill: 'none', strokeWidth: 5 }),
    h('circle', { className: 'ring-interest', cx: 21, cy: 21, r: 15.9155, fill: 'none', strokeWidth: 5,
      strokeDasharray: `${share} ${100 - share}`, strokeDashoffset: 25 }),
    h('text', { x: 21, y: 21.4, className: 'donut-num', textAnchor: 'middle' }, `${share.toFixed(0)}%`),
    h('text', { x: 21, y: 26.2, className: 'donut-sub', textAnchor: 'middle' }, 'interest'));
}

/** Stacked bars: principal and interest paid in each loan year. */
export function YearBars({ data, currency }) {
  const W = 640, H = 262, pad = { l: 46, r: 8, t: 10, b: 42 };
  const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const top = niceMax(Math.max(...data.map((d) => d.principal + d.interest)));
  const slot = iw / data.length;
  const bw = Math.max(2, slot * 0.68);
  const y = (v) => pad.t + ih - (v / top) * ih;
  const every = Math.ceil(data.length / 10);

  return h('svg', { className: 'chart', viewBox: `0 0 ${W} ${H}`, role: 'img',
    'aria-label': 'Principal and interest paid in each year of the loan' },
    [0, 0.25, 0.5, 0.75, 1].map((f) => h('g', { key: f },
      h('line', { className: 'gridline', x1: pad.l, x2: W - pad.r, y1: y(top * f), y2: y(top * f) }),
      h('text', { className: 'tick', x: pad.l - 6, y: y(top * f) + 3.5, textAnchor: 'end' }, axisLabel(top * f, currency)))),
    data.map((d, i) => {
      const x = pad.l + i * slot + (slot - bw) / 2;
      const pTop = y(d.principal), iTop = y(d.principal + d.interest);
      return h('g', { key: d.year },
        h('title', null, `Year ${d.year}: principal ${money(d.principal, currency)}, interest ${money(d.interest, currency)}`),
        h('rect', { className: 'bar-principal', x, y: pTop, width: bw, height: Math.max(0, pad.t + ih - pTop) }),
        h('rect', { className: 'bar-interest', x, y: iTop, width: bw, height: Math.max(0, pTop - iTop) }),
        (i % every === 0 || i === data.length - 1) &&
          h('text', { className: 'tick', x: x + bw / 2, y: H - 26, textAnchor: 'middle' }, d.year));
    }),
    h('text', { className: 'tick', x: pad.l + iw / 2, y: H - 6, textAnchor: 'middle' }, 'Loan year'));
}

/**
 * Balance and cumulative interest over time. Move the pointer over the chart
 * (or use the slider under it) to read any month.
 */
export function Timeline({ points, currency, month, onMonth }) {
  const W = 640, H = 270, pad = { l: 46, r: 14, t: 12, b: 38 };
  const n = points.length - 1;
  const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const top = niceMax(Math.max(points[0].balance, points[n].cumInterest));
  const x = (m) => pad.l + (m / n) * iw;
  const y = (v) => pad.t + ih - (v / top) * ih;
  const line = (key) => points.map((p, i) => `${i ? 'L' : 'M'}${x(p.month).toFixed(1)} ${y(p[key]).toFixed(1)}`).join('');
  const area = `${line('balance')}L${x(n).toFixed(1)} ${y(0)}L${x(0).toFixed(1)} ${y(0)}Z`;

  const inMonths = n <= 36;
  const unit = inMonths ? 1 : 12;
  const stepTicks = Math.max(1, Math.ceil(n / unit / 8));
  const ticks = [];
  for (let k = 0; k * unit <= n; k += stepTicks) ticks.push(k);

  const pick = (e) => {
    const box = e.currentTarget.ownerSVGElement.getBoundingClientRect();
    const fx = ((e.clientX - box.left) / box.width) * W;
    onMonth(clamp(Math.round(((fx - pad.l) / iw) * n), 0, n));
  };
  const p = points[month];

  return h('svg', { className: 'chart', viewBox: `0 0 ${W} ${H}`, role: 'img',
    'aria-label': 'Remaining balance and interest paid so far, month by month' },
    [0, 0.25, 0.5, 0.75, 1].map((f) => h('g', { key: f },
      h('line', { className: 'gridline', x1: pad.l, x2: W - pad.r, y1: y(top * f), y2: y(top * f) }),
      h('text', { className: 'tick', x: pad.l - 6, y: y(top * f) + 3.5, textAnchor: 'end' }, axisLabel(top * f, currency)))),
    ticks.map((k) => h('text', { key: k, className: 'tick', x: x(k * unit), y: H - 20, textAnchor: 'middle' }, k)),
    h('text', { className: 'tick', x: pad.l + iw / 2, y: H - 5, textAnchor: 'middle' }, inMonths ? 'Month' : 'Loan year'),
    h('path', { className: 'area-balance', d: area }),
    h('path', { className: 'line-balance', d: line('balance'), fill: 'none' }),
    h('path', { className: 'line-interest', d: line('cumInterest'), fill: 'none' }),
    h('line', { className: 'marker', x1: x(month), x2: x(month), y1: pad.t, y2: pad.t + ih }),
    h('circle', { className: 'dot-balance', cx: x(month), cy: y(p.balance), r: 4.5 }),
    h('circle', { className: 'dot-interest', cx: x(month), cy: y(p.cumInterest), r: 4.5 }),
    h('rect', { x: pad.l, y: pad.t, width: iw, height: ih, fill: 'transparent', style: { touchAction: 'pan-y', cursor: 'crosshair' },
      onPointerMove: pick, onPointerDown: pick }));
}

/** EMI-to-income meter: four labelled zones and a marker. Zones carry text, not just colour. */
export function Gauge({ ratio, band }) {
  const max = 60;
  const pos = (clamp(ratio, 0, max) / max) * 100;
  return h('div', { className: 'gauge', role: 'img',
    'aria-label': `EMI is ${ratio.toFixed(1)} percent of income: ${band.label}` },
    h('div', { className: 'gauge-track' },
      h('span', { className: 'z z-comfortable', style: { width: '50%' } }),
      h('span', { className: 'z z-manageable', style: { width: '16.667%' } }),
      h('span', { className: 'z z-tight', style: { width: '16.667%' } }),
      h('span', { className: 'z z-stretched', style: { width: '16.667%' } }),
      h('span', { className: 'gauge-pin', style: { left: `${pos}%` } })),
    h('div', { className: 'gauge-scale' },
      [['0%', 0], ['30%', 50], ['40%', 66.667], ['50%', 83.333], ['60%+', 100]].map(([t, l]) =>
        h('span', { key: t, style: { left: `${l}%` } }, t))));
}
