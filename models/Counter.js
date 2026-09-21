// models/Counter.js
const mongoose = require('mongoose');

const counterSchema = new mongoose.Schema({
  key: {
    type: String,
    required: true,
  },
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  seq: {
    type: Number,
    default: 0,
  },
});

// ---------- Indexes ----------
// One counter per key, per owner
counterSchema.index({ owner: 1, key: 1 }, { unique: true });

module.exports = mongoose.model('Counter', counterSchema);
