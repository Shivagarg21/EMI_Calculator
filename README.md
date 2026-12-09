# EMI Lab

A loan EMI calculator and analytics dashboard, written as a React app and shipped as a custom element, `<emi-calculator>`.
Prepared as a sample task for **Credit Samadhaan**.

There is no build step and no backend. The maths runs in the browser, so it works offline once React has loaded.

**Live demo:** _paste your hosted link here_

## What it does

**Calculator**
- Loan amount, yearly interest rate and tenure (years or months), each with a typed field and a synced slider.
- Validation as you edit: empty or non-numeric values, amounts outside 1,000 to 100 crore, rates outside 0 to 50%, tenures outside 1 to 600 months, extra payments larger than the loan, and a bad income value. Messages say what to fix. Results stay blank until the loan details are valid.
- Monthly EMI (rounded and to the paisa), total interest, total payment, debt-free month, and an EMI-to-income badge.
- INR, USD, EUR and GBP, with lakh and crore wording for INR. Auto, light and dark themes.

**Overview tab**
- Principal vs interest paid in each loan year.
- A loan timeline: remaining balance against interest paid so far. Hover or drag on the chart, or use the slider, to read any month.

**Analytics tab**
- Headline figures: interest per 100 borrowed, when half the principal is repaid, the month principal overtakes interest, and the share of interest paid in the first five years.
- Plain-language insights generated from the numbers.
- Affordability: EMI as a share of income, a four-zone meter (Comfortable up to 30%, Manageable to 40%, Tight to 50%, Stretched above), and the largest loan a 40% EMI budget supports at this rate and tenure.
- What-if tables with inline bars: different tenures, different rates, and monthly prepayments of 10%, 25% and 50% of the EMI.

**Schedule and Compare tabs**
- Yearly and monthly amortization tables, with a "Prepaid" column when an extra payment is set. Copy the schedule as CSV.
- Save up to four options, compare them side by side, flag the one with the least interest, load or remove any of them. They are kept in `localStorage`.

## Run it

```bash
npx serve .      # or: npm start
npm test         # 20 unit tests for the maths and analytics (Node 18+)
```

Open `index.html` through any static server. ES modules do not load from `file://`.
React 18.3.1 comes from jsDelivr through an import map in `index.html`.

## Use it as a component

```html
<script type="module" src="src/emi-calculator-element.js"></script>
<emi-calculator amount="2500000" rate="8.5" tenure="20" unit="years" currency="INR"></emi-calculator>
```

Attributes only set the starting values. Changing one later re-seeds the calculator.

## Layout

```
index.html                       import map and the element
src/emi.js                       EMI, schedule, validation, formatting
src/analytics.js                 timeline, milestones, what-ifs, affordability, insights
src/App.js                       state and page layout
src/panels.js                    Overview, Analytics, Schedule and Compare tabs
src/charts.js                    hand-drawn SVG charts (no chart library)
src/ui.js                        form fields, slider, segmented control, brand mark
src/emi-calculator-element.js    custom element wrapper
src/styles.css                   theme tokens and layout
test/                            emi.test.mjs and analytics.test.mjs
```

## How the maths works

`EMI = P · r · (1+r)^n / ((1+r)^n − 1)`, with `r = rate / 12 / 100` and `n` in months. A 0% rate falls back to `P / n`.
The schedule loops month by month: interest is balance × r, principal is EMI − interest, and any prepayment comes off the balance too.
The last month clears floating-point leftovers, so the balance ends at exactly zero.
The biggest affordable loan is the inverse formula: `EMI · ((1+r)^n − 1) / (r · (1+r)^n)`.

## How it was checked

- Unit tests: a known reference (10,00,000 at 10% for 10 years gives 13,215.07), 0% loans, prepayment, validation, and every analytics function.
- The crossover month and the five-year interest share are asserted against values computed independently (a closed-form balance and a separate Python run).
- 34 loan cases (small, huge, 0%, 50%, one month, 600 months, with and without prepayment) matched an independent Python implementation to rounding error.
- A real-browser run covers typing, validation, all four tabs, keyboard tab navigation, the chart scrubber, CSV copy, saved options across a reload, themes, extreme inputs, duplicate IDs, labels on every control, and horizontal overflow at phone width.

## Decisions

- **No JSX or bundler.** Components use `React.createElement`, so the repo runs on any static host.
- **Custom element in the light DOM.** Page CSS and theming reach it without shadow DOM plumbing.
- **Charts drawn by hand.** Fewer dependencies, and every chart has a text equivalent in a table.
- **Colour is never the only signal.** The affordability meter, the interest and principal series and the "better or worse" deltas all carry text labels.
- **Estimates only.** Lenders may round the EMI, add fees or reset floating rates, and their figures decide.

## Deploy

Any static host works (GitHub Pages, Netlify, Vercel, Cloudflare Pages). Publish the repo root.
