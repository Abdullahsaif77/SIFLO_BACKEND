function refundReceiptTemplate({ business, returnDoc, partyType }) {
  const isCustomer = partyType === 'customer';
  const title = isCustomer ? 'CUSTOMER REFUND RECEIPT' : 'SUPPLIER REFUND RECEIPT';

  const itemsRows = returnDoc.items
    .map(
      (it, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>${it.name}</td>
        <td style="text-align:center">${it.quantity}</td>
        <td style="text-align:right">${business.currencySymbol} ${it.price.toFixed(2)}</td>
        <td style="text-align:right">${business.currencySymbol} ${it.subtotal.toFixed(2)}</td>
      </tr>`
    )
    .join('');

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8" />
      <title>Refund ${returnDoc.returnNumber}</title>
      <style>
        body { font-family: Arial, sans-serif; padding: 24px; max-width: 800px; margin: auto; color: #222; }
        .header { text-align: center; padding-bottom: 16px; border-bottom: 2px solid #333; }
        .header h1 { margin: 0 0 4px; font-size: 24px; }
        .business { font-size: 12px; color: #555; }
        .meta { display: flex; justify-content: space-between; margin: 20px 0; font-size: 13px; line-height: 1.6; }
        .meta strong { display: block; font-size: 11px; text-transform: uppercase; color: #666; }
        table { width: 100%; border-collapse: collapse; }
        th, td { padding: 10px; border-bottom: 1px solid #ddd; font-size: 13px; }
        th { background: #f4f4f4; text-align: left; }
        .totals { margin-top: 20px; margin-left: auto; width: 320px; font-size: 13px; }
        .totals-row { display: flex; justify-content: space-between; padding: 6px 0; }
        .totals-row.grand { border-top: 2px solid #333; font-weight: bold; font-size: 15px; padding-top: 10px; }
        .footer { margin-top: 40px; text-align: center; font-size: 12px; color: #666; }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>${title}</h1>
        <p style="margin:4px 0; color:#666;">#${returnDoc.returnNumber}</p>
        <div class="business">
          <strong>${business.name}</strong><br>
          ${business.address || ''}<br>
          ${business.phone || ''}
        </div>
      </div>

      <div class="meta">
        <div>
          <strong>${isCustomer ? 'Refunded To' : 'Received From'}</strong>
          ${isCustomer ? returnDoc.customerName : returnDoc.supplierName}
        </div>
        <div style="text-align:right">
          <strong>Date</strong>
          ${new Date(returnDoc.createdAt).toLocaleDateString()}<br>
          <strong>Refund Method</strong>
          ${returnDoc.refundMethod || 'cash'}
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Product</th>
            <th style="text-align:center">Qty</th>
            <th style="text-align:right">Price</th>
            <th style="text-align:right">Subtotal</th>
          </tr>
        </thead>
        <tbody>${itemsRows}</tbody>
      </table>

      <div class="totals">
        <div class="totals-row grand"><span>Total Return</span><span>${
          business.currencySymbol
        } ${returnDoc.totalReturnAmount.toFixed(2)}</span></div>
        <div class="totals-row"><span>Cash Refunded</span><span>${business.currencySymbol} ${(
    returnDoc.refundAmount ||
    returnDoc.cashRefundReceived ||
    0
  ).toFixed(2)}</span></div>
        <div class="totals-row"><span>Credit Adjustment</span><span>${business.currencySymbol} ${(
    returnDoc.creditAdjustment || 0
  ).toFixed(2)}</span></div>
      </div>

      <div class="footer">${business.invoiceFooter || ''}</div>
    </body>
    </html>
  `;
}

module.exports = refundReceiptTemplate;
