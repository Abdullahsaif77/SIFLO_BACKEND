// utils/generateSessionNumber.js
const Counter = require('../models/Counter');

/**
 * Atomically generates the next cash session number for a specific owner.
 *
 * @param {string|ObjectId} ownerId - The user the counter belongs to
 * @returns {Promise<string>} e.g. "CS-2026-00001"
 */
async function generateSessionNumber(ownerId) {
  if (!ownerId) {
    throw new Error('ownerId is required to generate a session number');
  }

  const year = new Date().getFullYear();
  const key = `cashsession-${year}`;

  const counter = await Counter.findOneAndUpdate(
    { owner: ownerId, key },
    { $inc: { seq: 1 } },
    { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
  );

  const padded = String(counter.seq).padStart(5, '0');
  return `CS-${year}-${padded}`;
}

module.exports = generateSessionNumber;
