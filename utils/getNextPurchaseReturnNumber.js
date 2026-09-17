const Counter = require('../models/Counter');

async function getNextPurchaseReturnNumber() {
  const year = new Date().getFullYear();

  const counter = await Counter.findByIdAndUpdate(
    `purchase-return-${year}`,
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );

  const padded = String(counter.seq).padStart(5, '0');
  return `PRET-${year}-${padded}`;
}

module.exports = getNextPurchaseReturnNumber;
