// Small shared UI pieces: form fields, slider, segmented control.
import React from 'react';

const h = React.createElement;

export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export const cx = (...c) => c.filter(Boolean).join(' ');

export function Field({ id, label, hint, value, onChange, onBlur, error, prefix, suffix, children }) {
  const errId = `${id}-err`;
  return h('div', { className: cx('field', error && 'has-error') },
    h('div', { className: 'field-top' },
      h('label', { htmlFor: id }, label),
      hint && h('span', { className: 'hint' }, hint)),
    h('div', { className: 'input-wrap' },
      prefix && h('span', { className: 'affix', 'aria-hidden': 'true' }, prefix),
      h('input', {
        id, type: 'text', inputMode: 'decimal', autoComplete: 'off', spellCheck: false,
        value, onChange: (e) => onChange(e.target.value), onBlur,
        'aria-invalid': error ? 'true' : 'false',
        'aria-describedby': error ? errId : undefined,
      }),
      suffix && h('span', { className: 'affix', 'aria-hidden': 'true' }, suffix)),
    children,
    error && h('p', { id: errId, className: 'error', role: 'alert' }, error));
}

export function Slider({ id, label, value, min, max, step, onChange }) {
  const v = Number.isFinite(value) ? clamp(value, min, max) : min;
  const pct = ((v - min) / (max - min)) * 100;
  return h('input', {
    type: 'range', id, min, max, step, value: v, 'aria-label': label,
    style: { '--pct': `${pct}%` },
    onChange: (e) => onChange(e.target.value),
  });
}

export function Segmented({ label, value, options, onChange }) {
  return h('div', { className: 'seg', role: 'radiogroup', 'aria-label': label },
    options.map((o) => h('button', {
      key: o.value, type: 'button', role: 'radio', 'aria-checked': String(value === o.value),
      className: value === o.value ? 'on' : '', onClick: () => onChange(o.value),
    }, o.label)));
}

/** Brand mark: a ring that is mostly repaid, drawn by hand so there is no image to load. */
export function Mark() {
  return h('svg', { className: 'mark', viewBox: '0 0 40 40', 'aria-hidden': 'true' },
    h('rect', { x: 0, y: 0, width: 40, height: 40, rx: 11, className: 'mark-bg' }),
    h('circle', { cx: 20, cy: 20, r: 10, fill: 'none', strokeWidth: 4.5, className: 'mark-ring' }),
    h('circle', { cx: 20, cy: 20, r: 10, fill: 'none', strokeWidth: 4.5, strokeLinecap: 'round',
      strokeDasharray: '41 63', transform: 'rotate(-90 20 20)', className: 'mark-arc' }));
}
