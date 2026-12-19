import type { InvoiceDetail } from './service.js';

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const money = (paise: number) => currency.format(paise / 100);

function escape(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

export function printInvoice(bill: InvoiceDetail) {
  const { totals, lines, payments } = bill;
  const amount = (label: string, paise: number) => `<tr><th scope="row">${label}</th><td>${money(paise)}</td></tr>`;
  const invoiceNo = escape(bill.invoiceNo);
  return `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>FirstGear · ${invoiceNo}</title>
<style>
  @page { size: A4; margin: 18mm }
  body { margin: 3rem auto; padding: 0 1rem; max-width: 44rem; font: 15px/1.5 system-ui,sans-serif; color: #172735 }
  h1,h2,p { margin: 0 }
  h1 { font-size: 1.5rem }
  h2 { font-size: 1rem; margin-top: 2rem }
  header { border-bottom: 3px solid; padding-bottom: 1rem; margin-bottom: 1rem }
  table { border-collapse: collapse; width: 100%; margin-top: 1rem; font-variant-numeric: tabular-nums }
  tr { break-inside: avoid }
  th,td { text-align: left; border-bottom: 1px solid #cbd5e1; padding: .5rem 0; overflow-wrap: anywhere }
  tr > :last-child { text-align: right; white-space: nowrap; padding-left: .5rem }
  tfoot tr:last-child { font-size: 1.1rem; font-weight: bold }
  @media print { body { margin: 0; padding: 0 } tfoot { display: table-row-group } }
</style>
</head>
<body>
<header><h1>FirstGear Driving School</h1><p>Invoice ${invoiceNo} · ${escape(bill.issuedOn)}</p></header>
<p>Billed to <strong>${escape(bill.learnerName)}</strong></p>
<table>
<thead><tr><th>Description</th><th>Amount</th></tr></thead>
<tbody>${lines.map(line => amount(escape(line.description) + (line.category === 'gst' ? ' (sample)' : ''), line.amountPaise)).join('')}</tbody>
<tfoot>
${amount('School fees', totals.schoolPaise)}
${amount('Sample GST (18% inclusive)', totals.gstPaise)}
${amount('Government fees', totals.governmentPaise)}
${amount('Total', totals.totalPaise)}
${amount('Paid', totals.paidPaise)}
${amount('Balance due', totals.balancePaise)}
</tfoot></table>
${payments.length ? `<h2>Payments</h2><table><thead><tr><th>Receipt</th><th>Date and time (IST)</th><th>Method</th><th>Amount</th></tr></thead>
<tbody>${payments.map(p => `<tr><td>${escape(p.receiptNo)}</td><td>${p.receivedAt.slice(0, 16).replace('T',' ')}</td>
<td>${escape(p.method.toUpperCase())}</td><td>${money(p.amountPaise)}</td></tr>`).join('')}</tbody></table>` : ''}
</body></html>`;
}
