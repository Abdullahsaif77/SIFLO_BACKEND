const Counter = require('../models/Counter');

/**
 * Atomically generates the next purchase return number for a specific owner.
 *
 * @param {string|ObjectId} ownerId - The user the counter belongs to
 * @returns {Promise<string>} e.g. "PRET-2026-00001"
 */
async function getNextPurchaseReturnNumber(ownerId) {
  if (!ownerId) {
    throw new Error('ownerId is required to generate a purchase return number');
  }

  const year = new Date().getFullYear();
  const key = `purchase-return-${year}`;

  const counter = await Counter.findOneAndUpdate(
    { owner: ownerId, key },
    { $inc: { seq: 1 } },
    { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
  );

  const padded = String(counter.seq).padStart(5, '0');
  return `PRET-${year}-${padded}`;
}

module.exports = getNextPurchaseReturnNumber;
