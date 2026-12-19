import { splitInclusive } from '../../lib/money.js';
import type { InvoiceDetail } from './service.js';

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const money = (paise: number) => currency.format(paise / 100);

function escape(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

// The writer stores a GST row after each taxable charge, without a rate snapshot.
// Show the default rate only when every original charge matches that split.
function hasDefaultRate(lines: InvoiceDetail['lines']) {
  const fees = lines.filter(line => line.category !== 'government_fee');
  return fees.length > 0 && fees.length % 2 === 0 && fees.every((line, index) => {
    if (index % 2 === 0) return line.category !== 'gst';
    const gross = fees[index - 1].amountPaise + line.amountPaise;
    return line.category === 'gst' && splitInclusive(gross, 1800).gstPaise === line.amountPaise;
  });
}

export function printInvoice(bill: InvoiceDetail) {
  const { totals, lines, payments } = bill;
  const amount = (label: string, paise: number) => `<tr><th scope="row">${label}</th><td>${money(paise)}</td></tr>`;
  const invoiceNo = escape(bill.invoiceNo);
  const cgst = Math.floor(totals.gstPaise / 2);
  const sgst = totals.gstPaise - cgst;
  const rate = hasDefaultRate(lines) ? ' 9%' : '';
  return `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>FirstGear · ${invoiceNo}</title>
<style>
  @page { size: A4; margin: 16mm }
  body { margin: 3rem auto; padding: 0 1rem; max-width: 45rem; font: 14px/1.45 system-ui,sans-serif; color: #0b1e3c }
  h1,h2,p { margin: 0; overflow-wrap: anywhere }
  h1 { font-size: 1.35rem; letter-spacing: -.04em }
  h2 { font-size: 1rem; margin-top: 1.5rem; break-after: avoid }
  header { display: flex; align-items: center; flex-wrap: wrap; gap: 1rem; justify-content: space-between;
    border-bottom: 3px solid #2357e8; padding-bottom: 1rem; margin-bottom: 1.2rem }
  small,thead { color: #52617a }
  small { font-size: .78rem }
  svg { width: 2rem; vertical-align: middle; margin-right: .4rem }
  table { border-collapse: collapse; width: 100%; margin-top: .75rem; font-variant-numeric: tabular-nums }
  tr,.totals { break-inside: avoid }
  th,td { text-align: left; border-bottom: 1px solid #ccd4e2; padding: .55rem .4rem; overflow-wrap: anywhere }
  tr > :last-child { text-align: right; white-space: nowrap }
  tbody th { font-weight: 400 }
  .totals { margin: 1.2rem 0 0 auto; width: min(100%,22rem) }
  .totals tr:last-child > * { font-size: 1.1rem; font-weight: 700; color: #1b48cc; border-bottom: 2px solid }
  @media print { body { margin: 0; padding: 0 } }
</style>
</head>
<body>
<header>
<h1><svg aria-hidden="true" viewBox="0 0 52 42">
<path fill="#2357e8" d="M16 2h36l-5 9H11Zm-2 13h29l-5 9H21L12 40H0Z"/>
<path fill="#ff5b26" d="M5 2h8l-5 9H0Z"/></svg>FirstGear Driving School</h1>
<p><strong>Invoice ${invoiceNo}</strong><br><small>Issued ${escape(bill.issuedOn)}</small></p>
</header>
<p>Billed to <strong>${escape(bill.learnerName)}</strong></p>
<h2>Charges</h2>
<p><small>Driving instruction · SAC 999294</small></p>
<table>
<thead><tr><th>Description</th><th>Amount</th></tr></thead>
<tbody>
${lines.filter(line => line.category !== 'gst').map(line => amount(escape(line.description), line.amountPaise)).join('')}
${amount('CGST' + rate, cgst)}
${amount('SGST' + rate, sgst)}
</tbody></table>
<table class="totals"><tbody>
${amount('School fees', totals.schoolPaise)}
${amount(rate ? 'Sample GST (CGST + SGST)' : 'GST (CGST + SGST)', totals.gstPaise)}
${amount('Government fees', totals.governmentPaise)}
${amount('Total', totals.totalPaise)}
${amount('Paid', totals.paidPaise)}
${amount('Balance due', totals.balancePaise)}
</tbody></table>
${payments.length ? `<h2>Payments</h2><table><thead><tr><th>Receipt</th><th>Date and time (IST)</th><th>Method</th><th>Amount</th></tr></thead>
<tbody>${payments.map(p => `<tr><td>${escape(p.receiptNo)}</td><td>${escape(p.receivedAt.slice(0, 16).replace('T',' '))}</td>
<td>${escape(p.method.toUpperCase())}${p.reference ? `<br><small>${escape(p.reference)}</small>` : ''}</td>
<td>${money(p.amountPaise)}</td></tr>`).join('')}</tbody></table>` : ''}
</body></html>`;
}
