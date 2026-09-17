function paymentReceiptTemplate({ business, ledger, partyType }) {
  const isCustomer = partyType === 'customer';
  const title = isCustomer ? 'CUSTOMER PAYMENT RECEIPT' : 'SUPPLIER PAYMENT RECEIPT';

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8" />
      <title>Receipt ${ledger.reference}</title>
      <style>
        body { font-family: Arial, sans-serif; padding: 24px; max-width: 700px; margin: auto; color: #222; }
        .header { text-align: center; padding-bottom: 16px; border-bottom: 2px solid #333; }
        .header h1 { margin: 0 0 4px; font-size: 24px; }
        .business { font-size: 12px; color: #555; line-height: 1.5; }
        .box { border: 1px solid #ddd; padding: 16px; margin: 20px 0; border-radius: 6px; background: #fafafa; }
        .row { display: flex; justify-content: space-between; padding: 8px 0; font-size: 14px; border-bottom: 1px dashed #eee; }
        .row:last-child { border-bottom: none; }
        .row strong { color: #333; }
        .amount { font-size: 22px; font-weight: bold; color: #2a7; }
        .footer { margin-top: 40px; text-align: center; font-size: 12px; color: #666; }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>${title}</h1>
        <p style="margin:4px 0; color:#666;">#${ledger.reference}</p>
        <div class="business">
          <strong>${business.name}</strong><br>
          ${business.address || ''}${business.address ? '<br>' : ''}
          ${business.phone || ''}${business.phone ? ' • ' : ''}${business.email || ''}
        </div>
      </div>

      <div class="box">
        <div class="row"><strong>Date</strong><span>${new Date(
          ledger.transactionDate
        ).toLocaleString()}</span></div>
        <div class="row"><strong>${isCustomer ? 'Received From' : 'Paid To'}</strong><span>${
    ledger.partyName || '-'
  }</span></div>
        <div class="row"><strong>Payment Method</strong><span>${
          ledger.paymentMethod || '-'
        }</span></div>
        ${
          ledger.description
            ? `<div class="row"><strong>Description</strong><span>${ledger.description}</span></div>`
            : ''
        }
        <div class="row"><strong>Previous Balance</strong><span>${business.currencySymbol} ${(
    ledger.balanceBefore || 0
  ).toFixed(2)}</span></div>
        <div class="row"><strong>Balance After</strong><span>${
          business.currencySymbol
        } ${ledger.balanceAfter.toFixed(2)}</span></div>
        <div class="row amount-row" style="padding-top:16px;">
          <strong style="font-size:16px;">Amount ${isCustomer ? 'Received' : 'Paid'}</strong>
          <span class="amount">${business.currencySymbol} ${(isCustomer
    ? ledger.credit
    : ledger.debit
  ).toFixed(2)}</span>
        </div>
      </div>

      <div class="footer">${business.invoiceFooter || ''}</div>
    </body>
    </html>
  `;
}

module.exports = paymentReceiptTemplate;
