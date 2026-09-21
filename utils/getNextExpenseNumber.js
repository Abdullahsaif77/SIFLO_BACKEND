// utils/getNextExpenseNumber.js
const Counter = require('../models/Counter');

/**
 * Atomically generates the next expense number for a specific owner.
 *
 * @param {string|ObjectId} ownerId - The user the counter belongs to
 * @returns {Promise<string>} e.g. "EXP-2026-00001"
 */
async function getNextExpenseNumber(ownerId) {
  if (!ownerId) {
    throw new Error('ownerId is required to generate an expense number');
  }

  const year = new Date().getFullYear();
  const key = `expense-${year}`;

  const counter = await Counter.findOneAndUpdate(
    { owner: ownerId, key },
    { $inc: { seq: 1 } },
    { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
  );

  const padded = String(counter.seq).padStart(5, '0');
  return `EXP-${year}-${padded}`;
}

module.exports = getNextExpenseNumber;
