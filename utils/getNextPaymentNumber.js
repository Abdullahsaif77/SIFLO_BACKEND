const Counter = require('../models/Counter');

async function getNextPaymentNumber(userId) {
  const year = new Date().getFullYear();
  const key = `payment-${year}`;

  const counter = await Counter.findOneAndUpdate(
    { key, owner: userId },
    { $inc: { seq: 1 }, $setOnInsert: { owner: userId, key } },
    { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
  );

  const padded = String(counter.seq).padStart(5, '0');
  return `PAY-${year}-${padded}`;
}

module.exports = getNextPaymentNumber;
