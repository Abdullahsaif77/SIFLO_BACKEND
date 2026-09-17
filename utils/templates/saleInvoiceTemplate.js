function saleInvoiceTemplate({ business, sale, isPdf = false }) {
  const itemsRows = sale.items
    .map(
      (it, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>
          <strong>${it.name}</strong>
          ${it.sku ? `<br><small>SKU: ${it.sku}</small>` : ''}
        </td>
        <td style="text-align:center">${it.quantity}</td>
        <td style="text-align:right">${business.currencySymbol} ${it.price.toFixed(2)}</td>
        <td style="text-align:right">${business.currencySymbol} ${(it.discount || 0).toFixed(
        2
      )}</td>
        <td style="text-align:right">${business.currencySymbol} ${it.subtotal.toFixed(2)}</td>
      </tr>`
    )
    .join('');

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8" />
      <title>Invoice ${sale.invoiceNumber}</title>
      <style>
        * { box-sizing: border-box; }
        body { font-family: Arial, sans-serif; padding: 24px; color: #222; max-width: 800px; margin: auto; }
        .header { display: flex; justify-content: space-between; border-bottom: 2px solid #333; padding-bottom: 16px; }
        .header h1 { margin: 0; font-size: 28px; }
        .business { text-align: right; font-size: 13px; line-height: 1.5; }
        .meta { display: flex; justify-content: space-between; margin: 24px 0; }
        .meta-block { font-size: 13px; line-height: 1.6; }
        .meta-block strong { display: block; font-size: 11px; text-transform: uppercase; color: #666; margin-bottom: 4px; }
        table { width: 100%; border-collapse: collapse; margin-top: 12px; }
        th, td { padding: 10px; border-bottom: 1px solid #ddd; font-size: 13px; }
        th { background: #f4f4f4; text-align: left; text-transform: uppercase; font-size: 11px; }
        .totals { margin-top: 20px; margin-left: auto; width: 320px; font-size: 13px; }
        .totals-row { display: flex; justify-content: space-between; padding: 6px 0; }
        .totals-row.grand { border-top: 2px solid #333; font-weight: bold; font-size: 15px; padding-top: 10px; }
        .totals-row.paid { color: #2a7; }
        .totals-row.remaining { color: #d33; }
        .footer { margin-top: 40px; padding-top: 16px; border-top: 1px solid #ddd; text-align: center; font-size: 12px; color: #666; }
        .badge { display: inline-block; padding: 4px 10px; border-radius: 4px; font-size: 11px; text-transform: uppercase; }
        .badge-paid { background: #d4edda; color: #155724; }
        .badge-partial { background: #fff3cd; color: #856404; }
        .badge-unpaid { background: #f8d7da; color: #721c24; }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          <h1>INVOICE</h1>
          <p style="margin: 4px 0; color: #666;">#${sale.invoiceNumber}</p>
        </div>
        <div class="business">
          <strong>${business.name}</strong><br>
          ${business.address || ''}${business.address ? '<br>' : ''}
          ${business.city || ''}${business.city ? ', ' : ''}${business.state || ''}<br>
          ${business.phone ? `Phone: ${business.phone}<br>` : ''}
          ${business.email ? `Email: ${business.email}<br>` : ''}
          ${business.taxNumber ? `${business.taxLabel}: ${business.taxNumber}` : ''}
        </div>
      </div>

      <div class="meta">
        <div class="meta-block">
          <strong>Bill To</strong>
          ${sale.customerName}<br>
          ${sale.customerPhone || ''}
        </div>
        <div class="meta-block">
          <strong>Invoice Date</strong>
          ${new Date(sale.createdAt).toLocaleDateString()}<br>
          <strong style="margin-top:8px">Payment Status</strong>
          <span class="badge badge-${sale.paymentStatus}">${sale.paymentStatus}</span>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Product</th>
            <th style="text-align:center">Qty</th>
            <th style="text-align:right">Price</th>
            <th style="text-align:right">Discount</th>
            <th style="text-align:right">Subtotal</th>
          </tr>
        </thead>
        <tbody>
          ${itemsRows}
        </tbody>
      </table>

      <div class="totals">
        <div class="totals-row"><span>Subtotal</span><span>${
          business.currencySymbol
        } ${sale.subtotal.toFixed(2)}</span></div>
        <div class="totals-row"><span>Discount</span><span>- ${
          business.currencySymbol
        } ${sale.discount.toFixed(2)}</span></div>
        <div class="totals-row"><span>Tax</span><span>${business.currencySymbol} ${sale.tax.toFixed(
    2
  )}</span></div>
        <div class="totals-row grand"><span>Grand Total</span><span>${
          business.currencySymbol
        } ${sale.grandTotal.toFixed(2)}</span></div>
        <div class="totals-row paid"><span>Paid</span><span>${
          business.currencySymbol
        } ${sale.paidAmount.toFixed(2)}</span></div>
        <div class="totals-row remaining"><span>Remaining</span><span>${
          business.currencySymbol
        } ${sale.remainingAmount.toFixed(2)}</span></div>
      </div>

      ${
        sale.notes
          ? `<p style="margin-top:24px; font-size:12px; color:#555;"><strong>Notes:</strong> ${sale.notes}</p>`
          : ''
      }

      <div class="footer">
        ${business.invoiceFooter || ''}
        ${business.termsAndConditions ? `<br><small>${business.termsAndConditions}</small>` : ''}
      </div>
    </body>
    </html>
  `;
}

module.exports = saleInvoiceTemplate;
