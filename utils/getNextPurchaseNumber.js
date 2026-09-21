const Counter = require('../models/Counter');

/**
 * Atomically generates the next purchase order number for a specific owner.
 *
 * @param {string|ObjectId} ownerId - The user the counter belongs to
 * @returns {Promise<string>} e.g. "PO-2026-00001"
 */
async function getNextPurchaseNumber(ownerId) {
  if (!ownerId) {
    throw new Error('ownerId is required to generate a purchase number');
  }

  const year = new Date().getFullYear();
  const key = `purchase-${year}`;

  const counter = await Counter.findOneAndUpdate(
    { owner: ownerId, key },
    { $inc: { seq: 1 } },
    { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
  );

  const padded = String(counter.seq).padStart(5, '0');
  return `PO-${year}-${padded}`;
}

module.exports = getNextPurchaseNumber;
