const mongoose = require('mongoose');

const cashTransactionSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: true,
      enum: [
        'opening', // start of session
        'sale',
        'purchase', // cash sale
        'customer_payment', // customer paid cash
        'supplier_payment', // paid supplier cash
        'expense', // paid expense cash
        'refund', // refunded cash to customer
        'adjustment_in', // manual cash in
        'adjustment_out', // manual cash out
        'closing', // session close
      ],
    },

    direction: {
      type: String,
      required: true,
      enum: ['in', 'out'],
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [0, 'Amount must be positive'],
    },

    balanceAfter: {
      type: Number,
      required: true,
      min: 0,
    },

    session: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CashSession',
      default: null,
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

cashTransactionSchema.index({ session: 1, transactionDate: -1 });
cashTransactionSchema.index({ type: 1 });
cashTransactionSchema.index({ transactionDate: -1 });

module.exports = mongoose.model('CashTransaction', cashTransactionSchema);
