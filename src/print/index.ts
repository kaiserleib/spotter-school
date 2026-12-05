// The printed dope card (docs/design.md → "The printed card"): one self-contained HTML
// page, black on white, sized to cut out at 4 × 6 in. Only `printHtml` touches the DOM.
import { REF_WIND } from '../content/grading';
import type { Rifle } from '../sim/types';

/** What the page needs from a card row (a `CardRow` from `gfx/dopecard` fits). */
export interface PrintRow {
  range: number;
  elev: string;
  wind: string;
}

const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c] as string);
}

const UNITS = {
  imperial: {
    range: 'yd',
    small: 'in',
    vel: 'fps',
    temp: '°F',
    pressure: 'inHg',
    alt: 'ft',
    wind: 'mph',
  },
  metric: {
    range: 'm',
    small: 'cm',
    vel: 'm/s',
    temp: '°C',
    pressure: 'hPa',
    alt: 'm',
    wind: 'm/s',
  },
} as const;

export const CONFIRM_LINE =
  'Computed numbers are a starting point. Confirm them on a range before you rely on them.';

// The card is 6 in tall; this much of it is left for the table once the rest is set.
const TABLE_IN = 4.2;
const MAX_ROW_IN = 0.3;
const MAX_FONT_PT = 11;

/** A complete HTML document for the rifle's card. `rows` are printed as given. */
export function dopeCardHtml(rifle: Rifle, rows: readonly PrintRow[], dateText: string): string {
  const u = UNITS[rifle.system];
  const angle = rifle.scope.unit === 'mil' ? 'mil' : 'MOA';
  const e = escapeHtml;
  // Finer steps mean more rows on the same card: the rows shrink to fit one page.
  // Rounded down to what is printed, so the rows can never add up to more than the space.
  const rowIn = Math.floor(Math.min(MAX_ROW_IN, TABLE_IN / (rows.length + 1)) * 1000) / 1000;
  const fontPt = Math.min(MAX_FONT_PT, rowIn * 72 * 0.72);
  const load = [
    `${rifle.mv} ${u.vel}`,
    `${rifle.weight} gr`,
    `BC ${rifle.bc} ${rifle.drag}`,
    `sight ${rifle.sightHeight} ${u.small}`,
    `zero ${rifle.zero} ${u.range}`,
  ].join(' · ');
  const air = [
    `${rifle.temp} ${u.temp}`,
    rifle.airBy === 'pressure'
      ? `${rifle.pressure} ${u.pressure}`
      : `${rifle.altitude} ${u.alt} altitude`,
    `${rifle.humidity}% humidity`,
  ].join(' · ');
  const body = rows
    .map(
      (r) =>
        `<tr><td>${e(String(r.range))}</td><td>${e(r.elev)}</td><td>${e(r.wind)}</td><td class="notes"></td></tr>`,
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Dope card: ${e(rifle.name)}</title>
<style>
@page { margin: 0.5in; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #fff; color: #000; }
body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
.card {
  width: 4in;
  height: 6in;
  margin: 0.25in auto;
  padding: 0.14in 0.16in;
  border: 1px dashed #000;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  page-break-inside: avoid;
  break-inside: avoid;
}
@media print { .card { margin: 0; } }
h1 { margin: 0; font-size: 13pt; line-height: 1.15; }
.meta { margin: 0.03in 0 0; font-size: 7.5pt; line-height: 1.3; }
table {
  width: 100%;
  margin-top: 0.07in;
  border-collapse: collapse;
  font-size: ${fontPt.toFixed(2)}pt;
  font-variant-numeric: tabular-nums;
}
th, td {
  height: ${rowIn.toFixed(3)}in;
  padding: 0 0.05in;
  border: 1px solid #000;
  text-align: right;
  line-height: 1;
}
th { font-size: 0.72em; text-transform: uppercase; }
th small { font-weight: normal; text-transform: none; }
td:first-child, td:nth-child(2) { font-weight: bold; }
.notes { width: 42%; text-align: left; }
.foot { margin-top: auto; padding-top: 0.05in; font-size: 6.5pt; line-height: 1.3; }
.foot p { margin: 0; }
</style>
</head>
<body>
<div class="card">
<h1>${e(rifle.name)}</h1>
<p class="meta">${e(load)}</p>
<table>
<thead>
<tr><th>Range <small>${e(u.range)}</small></th><th>Up <small>${e(angle)}</small></th><th>Wind <small>${e(angle)}</small></th><th class="notes">Notes</th></tr>
</thead>
<tbody>
${body}
</tbody>
</table>
<div class="foot">
<p>Wind: ${e(String(REF_WIND[rifle.system]))} ${e(u.wind)}, full value. Hold into the wind.</p>
<p>Air: ${e(air)}</p>
<p>${e(dateText)}</p>
<p>${e(CONFIRM_LINE)}</p>
</div>
</div>
</body>
</html>
`;
}

const REMOVE_AFTER_MS = 60_000;

/** Prints a document through a hidden iframe, which is removed once the dialog is done. */
export function printHtml(html: string): void {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  // Zero-sized rather than display:none, which some browsers refuse to print from.
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  let removed = false;
  const remove = (): void => {
    if (removed) return;
    removed = true;
    frame.remove();
  };
  frame.onload = () => {
    const win = frame.contentWindow;
    if (!win) {
      remove();
      return;
    }
    win.addEventListener('afterprint', remove);
    // Where `afterprint` never fires, don't leave the frame behind for good.
    setTimeout(remove, REMOVE_AFTER_MS);
    win.focus();
    win.print();
  };
  frame.srcdoc = html;
  document.body.appendChild(frame);
}
