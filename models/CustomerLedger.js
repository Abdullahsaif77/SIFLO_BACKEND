const mongoose = require('mongoose');

const customerLedgerSchema = new mongoose.Schema(
  {
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: true,
    },

    type: {
      type: String,
      required: true,
      enum: ['opening', 'sale', 'payment', 'return', 'adjustment'],
    },

    // debit = increases what customer owes (sale)
    // credit = decreases what customer owes (payment / return)
    debit: {
      type: Number,
      default: 0,
      min: 0,
    },
    credit: {
      type: Number,
      default: 0,
      min: 0,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    balanceAfter: {
      type: Number,
      required: true,
      // running balance after this entry
    },

    reference: {
      type: String,
      trim: true,
      default: '', // invoice #, payment #, return #
    },

    referenceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null, // _id of Sale / Payment / Return
    },

    description: {
      type: String,
      trim: true,
      default: '',
    },

    paymentMethod: {
      type: String,
      enum: ['cash', 'card', 'bank', 'credit', 'other', null],
      default: null,
    },

    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    transactionDate: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

customerLedgerSchema.index({ customer: 1, transactionDate: -1 });
customerLedgerSchema.index({ type: 1 });

module.exports = mongoose.model('CustomerLedger', customerLedgerSchema);
