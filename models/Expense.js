const mongoose = require('mongoose');

const expenseSchema = new mongoose.Schema(
  {
    expenseNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },

    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ExpenseCategory',
      required: [true, 'Expense category is required'],
    },

    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    categoryName: {
      type: String,
      trim: true,
      default: '',
    },

    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [0.0001, 'Amount must be positive'],
    },

    paymentMethod: {
      type: String,
      enum: ['cash', 'card', 'bank', 'cheque', 'other'],
      default: 'cash',
    },

    expenseDate: {
      type: Date,
      default: Date.now,
    },

    reference: {
      type: String,
      trim: true,
      default: '',
    },

    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Description cannot exceed 500 characters'],
    },

    notes: {
      type: String,
      trim: true,
      default: '',
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    status: {
      type: String,
      enum: ['active', 'cancelled'],
      default: 'active',
    },
  },
  { timestamps: true }
);

expenseSchema.index({ owner: 1, expenseNumber: 1 }, { unique: true });

// Query helpers
expenseSchema.index({ owner: 1, category: 1, expenseDate: -1 });
expenseSchema.index({ owner: 1, expenseDate: -1 });
expenseSchema.index({ owner: 1, status: 1 });

module.exports = mongoose.model('Expense', expenseSchema);
