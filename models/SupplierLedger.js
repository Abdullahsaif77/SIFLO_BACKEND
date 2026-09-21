const mongoose = require('mongoose');

const supplierLedgerSchema = new mongoose.Schema(
  {
    supplier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      required: true,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      required: true,
      enum: [
        'opening', // opening balance entry
        'purchase', // purchase made → you owe more
        'payment', // you paid supplier → reduces payable
        'return', // you returned goods → reduces payable
        'adjustment', // manual correction
      ],
    },

    // debit = reduces what you owe (payment / return)
    // credit = increases what you owe (purchase)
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

    balanceAfter: {
      type: Number,
      required: true,
    },

    reference: {
      type: String,
      trim: true,
      default: '',
    },

    referenceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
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

supplierLedgerSchema.index({ supplier: 1, transactionDate: -1 });
supplierLedgerSchema.index({ type: 1 });

module.exports = mongoose.model('SupplierLedger', supplierLedgerSchema);
