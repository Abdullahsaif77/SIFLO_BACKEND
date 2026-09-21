const Counter = require('../models/Counter');

/**
 * Atomically increments and returns the next invoice number for a specific owner.
 *
 * @param {string|ObjectId} ownerId - The user/owner the counter belongs to
 * @param {string} [prefix='INV'] - Prefix for the number (e.g., 'INV', 'SALE', 'PO')
 * @returns {Promise<string>} e.g. "INV-00001"
 */
async function getNextInvoiceNumber(ownerId, prefix = 'INV') {
  if (!ownerId) {
    throw new Error('ownerId is required to generate a counter');
  }

  // Counter key includes the year so numbers reset annually (optional — adjust to taste)
  const year = new Date().getFullYear();
  const key = `${prefix.toLowerCase()}-${year}`; // e.g. "inv-2026"

  const counter = await Counter.findOneAndUpdate(
    { owner: ownerId, key },
    { $inc: { seq: 1 } },
    { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
  );

  const padded = String(counter.seq).padStart(5, '0');
  return `${prefix}-${year}-${padded}`; // e.g. "INV-2026-00001"
}

module.exports = getNextInvoiceNumber;
