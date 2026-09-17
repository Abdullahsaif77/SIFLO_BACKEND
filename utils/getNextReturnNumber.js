const Counter = require('../models/Counter');

async function getNextReturnNumber() {
  const year = new Date().getFullYear();

  const counter = await Counter.findByIdAndUpdate(
    `sale-return-${year}`,
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );

  const padded = String(counter.seq).padStart(5, '0');
  return `RET-${year}-${padded}`;
}

module.exports = getNextReturnNumber;
