// utils/exportImport.js
const mongoose = require('mongoose');

const EXCLUDED_MODELS = ['User', 'BackupLog', 'BusinessInfo', 'Session'];

function getCollectionNames() {
  const names = mongoose.modelNames();

  if (!names || names.length === 0) {
    console.warn(
      '[Backup] No models registered with mongoose. ' +
        'Make sure your model files are required before calling backup endpoints.'
    );
    return [];
  }

  return names.filter(n => !EXCLUDED_MODELS.includes(n));
}

function reviveDocument(doc) {
  if (doc === null || doc === undefined) return doc;
  if (Array.isArray(doc)) return doc.map(reviveDocument);
  if (typeof doc !== 'object') return doc;

  const revived = { ...doc };

  for (const key of Object.keys(revived)) {
    const value = revived[key];

    if (value === null || value === undefined) continue;

    // _id → ObjectId
    if (key === '_id' && typeof value === 'string') {
      try {
        revived[key] = new mongoose.Types.ObjectId(value);
      } catch (e) {
        // Not a valid ObjectId — leave as-is
      }
      continue;
    }

    // ISO date string → Date
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
      const date = new Date(value);
      if (!isNaN(date.getTime())) {
        revived[key] = date;
        continue;
      }
    }

    // Recurse into arrays
    if (Array.isArray(value)) {
      revived[key] = value.map(v => {
        if (v && typeof v === 'object') return reviveDocument(v);
        return v;
      });
      continue;
    }

    // Recurse into nested objects (but not Dates, which are objects too)
    if (value && typeof value === 'object' && !(value instanceof Date)) {
      revived[key] = reviveDocument(value);
    }
  }

  return revived;
}

// ----------------------------------------------------------------
// Merge: insert each document only if its _id doesn't already exist.
// Uses the raw collection driver so nothing is overwritten.
// ----------------------------------------------------------------
async function mergeCollection(Model, docs) {
  const result = { inserted: 0, skipped: 0, failed: 0 };

  for (const doc of docs) {
    try {
      const revived = reviveDocument(doc);

      const exists = await Model.findById(revived._id).select('_id').lean();
      if (exists) {
        result.skipped++;
        continue;
      }

      await Model.collection.insertOne(revived);
      result.inserted++;
    } catch (err) {
      result.failed++;
      console.error(`Merge failed for ${Model.modelName}:`, err.message);
    }
  }

  return result;
}

module.exports = {
  getCollectionNames,
  reviveDocument,
  mergeCollection,
};
