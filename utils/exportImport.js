const mongoose = require('mongoose');

// Collections to export/import in order
const COLLECTIONS = [
  'categories',
  'brands',
  'products',
  'customers',
  'suppliers',
  'inventory',
  'stockmovements',
  'sales',
  'purchases',
  'customerledgers',
  'supplierledgers',
  'salereturns',
  'purchasereturns',
  'expenses',
  'expensecategories',
  'cashsessions',
  'cashtransactions',
  'counters',
];

// Convert Date strings to Date objects, ObjectId strings to ObjectIds
function reviveDocument(doc) {
  const revived = { ...doc };

  for (const key of Object.keys(revived)) {
    const value = revived[key];

    if (value === null || value === undefined) continue;

    // ObjectId
    if (key === '_id' && typeof value === 'string') {
      revived[key] = new mongoose.Types.ObjectId(value);
      continue;
    }

    // Nested ObjectId refs (end with common names) — skip, they'll be handled if needed
    // Handle Date fields
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
      const date = new Date(value);
      if (!isNaN(date.getTime())) {
        revived[key] = date;
        continue;
      }
    }

    // Arrays
    if (Array.isArray(value)) {
      revived[key] = value.map(v => {
        if (v && typeof v === 'object') return reviveDocument(v);
        return v;
      });
    }

    // Nested objects
    if (value && typeof value === 'object' && !(value instanceof Date)) {
      revived[key] = reviveDocument(value);
    }
  }

  return revived;
}

// Merge: insert only if _id doesn't exist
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

module.exports = { COLLECTIONS, reviveDocument, mergeCollection };
