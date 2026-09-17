const Counter = require('../models/Counter');

async function getNextInvoiceNumber() {
  const counter = await Counter.findByIdAndUpdate(
    'invoice',
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );

  const padded = String(counter.seq).padStart(5, '0');
  return `INV-${padded}`;
}

module.exports = getNextInvoiceNumber;
