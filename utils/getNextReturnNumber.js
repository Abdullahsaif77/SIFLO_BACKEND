// utils/getNextReturnNumber.js
const Counter = require('../models/Counter');

/**
 * Atomically generates the next sale return number for a specific owner.
 *
 * @param {string|ObjectId} ownerId - The user the counter belongs to
 * @returns {Promise<string>} e.g. "RET-2026-00001"
 */
async function getNextReturnNumber(ownerId) {
  if (!ownerId) {
    throw new Error('ownerId is required to generate a return number');
  }

  const year = new Date().getFullYear();
  const key = `sale-return-${year}`;

  const counter = await Counter.findOneAndUpdate(
    { owner: ownerId, key },
    { $inc: { seq: 1 } },
    { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
  );

  const padded = String(counter.seq).padStart(5, '0');
  return `RET-${year}-${padded}`;
}

module.exports = getNextReturnNumber;
