const Counter = require('../models/Counter');

async function getNextPurchaseNumber() {
  const year = new Date().getFullYear();

  const counter = await Counter.findByIdAndUpdate(
    `purchase-${year}`,
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );

  const padded = String(counter.seq).padStart(5, '0');
  return `PO-${year}-${padded}`;
}

module.exports = getNextPurchaseNumber;
