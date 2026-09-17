const mongoose = require('mongoose');

const cashSessionSchema = new mongoose.Schema(
  {
    sessionNumber: {
      type: String,
      required: true,
      unique: true,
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

cashSessionSchema.index({ sessionDate: -1 });
cashSessionSchema.index({ status: 1 });

module.exports = mongoose.model('CashSession', cashSessionSchema);
