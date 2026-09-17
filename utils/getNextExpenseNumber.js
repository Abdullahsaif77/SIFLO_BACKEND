const Counter = require('../models/Counter');

async function getNextExpenseNumber() {
  const year = new Date().getFullYear();

  const counter = await Counter.findByIdAndUpdate(
    `expense-${year}`,
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );

  const padded = String(counter.seq).padStart(5, '0');
  return `EXP-${year}-${padded}`;
}

module.exports = getNextExpenseNumber;
