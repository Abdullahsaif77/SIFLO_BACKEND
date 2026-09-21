// models/CashSession.js
const mongoose = require('mongoose');

const cashSessionSchema = new mongoose.Schema(
  {
    sessionNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },

    sessionDate: {
      type: Date,
      required: true,
      default: Date.now,
    },

    openingCash: {
      type: Number,
      required: true,
      min: [0, 'Opening cash cannot be negative'],
      default: 0,
    },

    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    totalCashSales: { type: Number, default: 0, min: 0 },
    totalCustomerPayments: { type: Number, default: 0, min: 0 },
    totalSupplierPayments: { type: Number, default: 0, min: 0 },
    totalExpenses: { type: Number, default: 0, min: 0 },
    totalRefunds: { type: Number, default: 0, min: 0 },
    totalAdjustmentsIn: { type: Number, default: 0, min: 0 },
    totalAdjustmentsOut: { type: Number, default: 0, min: 0 },

    expectedCash: {
      type: Number,
      default: 0,
      min: 0,
    },

    actualCash: {
      type: Number,
      default: null,
      min: 0,
    },

    difference: {
      type: Number,
      default: 0,
    },

    status: {
      type: String,
      enum: ['open', 'closed'],
      default: 'open',
    },

    openedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    closedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    closedAt: {
      type: Date,
      default: null,
    },

    notes: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true }
);

// ---------- Indexes ----------
// Session number is unique per owner, not globally
cashSessionSchema.index({ owner: 1, sessionNumber: 1 }, { unique: true });

// Query helpers — always prefix with owner
cashSessionSchema.index({ owner: 1, sessionDate: -1 });
cashSessionSchema.index({ owner: 1, status: 1 });

// Find the currently open session for a user — only one at a time
cashSessionSchema.index(
  { owner: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'open' },
    name: 'one_open_session_per_owner',
  }
);

module.exports = mongoose.model('CashSession', cashSessionSchema);
