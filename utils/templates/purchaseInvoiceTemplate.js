function purchaseInvoiceTemplate({ business, purchase }) {
  const itemsRows = purchase.items
    .map(
      (it, i) => `
      <tr>
        <td>${i + 1}</td>
        <td><strong>${it.name}</strong>${it.sku ? `<br><small>SKU: ${it.sku}</small>` : ''}</td>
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
      <title>Purchase ${purchase.invoiceNumber}</title>
      <style>
        * { box-sizing: border-box; }
        body { font-family: Arial, sans-serif; padding: 24px; color: #222; max-width: 800px; margin: auto; }
        .header { display: flex; justify-content: space-between; border-bottom: 2px solid #333; padding-bottom: 16px; }
        .header h1 { margin: 0; font-size: 28px; }
        .business { text-align: right; font-size: 13px; line-height: 1.5; }
        .meta { display: flex; justify-content: space-between; margin: 24px 0; font-size: 13px; line-height: 1.6; }
        .meta strong { display: block; font-size: 11px; text-transform: uppercase; color: #666; margin-bottom: 4px; }
        table { width: 100%; border-collapse: collapse; margin-top: 12px; }
        th, td { padding: 10px; border-bottom: 1px solid #ddd; font-size: 13px; }
        th { background: #f4f4f4; text-align: left; text-transform: uppercase; font-size: 11px; }
        .totals { margin-top: 20px; margin-left: auto; width: 320px; font-size: 13px; }
        .totals-row { display: flex; justify-content: space-between; padding: 6px 0; }
        .totals-row.grand { border-top: 2px solid #333; font-weight: bold; font-size: 15px; padding-top: 10px; }
        .footer { margin-top: 40px; padding-top: 16px; border-top: 1px solid #ddd; text-align: center; font-size: 12px; color: #666; }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          <h1>PURCHASE</h1>
          <p style="margin: 4px 0; color: #666;">#${purchase.invoiceNumber}</p>
        </div>
        <div class="business">
          <strong>${business.name}</strong><br>
          ${business.address || ''}${business.address ? '<br>' : ''}
          ${business.phone ? `Phone: ${business.phone}<br>` : ''}
          ${business.taxNumber ? `${business.taxLabel}: ${business.taxNumber}` : ''}
        </div>
      </div>

      <div class="meta">
        <div>
          <strong>Supplier</strong>
          ${purchase.supplierName}<br>
          ${purchase.supplierPhone || ''}
        </div>
        <div style="text-align:right">
          <strong>Date</strong>
          ${new Date(purchase.createdAt).toLocaleDateString()}<br>
          <strong style="margin-top:8px">Status</strong>
          ${purchase.paymentStatus}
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
        <tbody>${itemsRows}</tbody>
      </table>

      <div class="totals">
        <div class="totals-row"><span>Subtotal</span><span>${
          business.currencySymbol
        } ${purchase.subtotal.toFixed(2)}</span></div>
        <div class="totals-row"><span>Discount</span><span>- ${
          business.currencySymbol
        } ${purchase.discount.toFixed(2)}</span></div>
        <div class="totals-row"><span>Tax</span><span>${
          business.currencySymbol
        } ${purchase.tax.toFixed(2)}</span></div>
        <div class="totals-row grand"><span>Grand Total</span><span>${
          business.currencySymbol
        } ${purchase.grandTotal.toFixed(2)}</span></div>
        <div class="totals-row"><span>Paid</span><span>${
          business.currencySymbol
        } ${purchase.paidAmount.toFixed(2)}</span></div>
        <div class="totals-row"><span>Remaining</span><span>${
          business.currencySymbol
        } ${purchase.remainingAmount.toFixed(2)}</span></div>
      </div>

      <div class="footer">${business.invoiceFooter || ''}</div>
    </body>
    </html>
  `;
}

module.exports = purchaseInvoiceTemplate;
