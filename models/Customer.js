const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Customer name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },

    phone: {
      type: String,
      required: [true, 'Phone is required'],
      trim: true,
      match: [/^[0-9+\-\s]{7,20}$/, 'Please provide a valid phone number'],
    },

    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
      match: [/^$|^[\w.-]+@[\w.-]+\.\w+$/, 'Please provide a valid email'],
    },

    address: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Address cannot exceed 300 characters'],
    },

    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [1000, 'Notes cannot exceed 1000 characters'],
    },

    openingBalance: {
      type: Number,
      default: 0,
      // Positive = customer owes you (receivable)
      // Negative = you owe customer (payable / advance)
    },

    currentBalance: {
      type: Number,
      default: 0,
    },

    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    creditLimit: {
      type: Number,
      default: 0,
      min: [0, 'Credit limit cannot be negative'],
    },

    customerType: {
      type: String,
      enum: ['retail', 'wholesale', 'vip'],
      default: 'retail',
    },

    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
    },

    lastTransactionAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

customerSchema.virtual('outstandingBalance').get(function () {
  return this.currentBalance > 0 ? this.currentBalance : 0;
});

customerSchema.virtual('advanceBalance').get(function () {
  return this.currentBalance < 0 ? Math.abs(this.currentBalance) : 0;
});

customerSchema.virtual('isOverCreditLimit').get(function () {
  return this.creditLimit > 0 && this.currentBalance > this.creditLimit;
});

customerSchema.set('toJSON', { virtuals: true });
customerSchema.set('toObject', { virtuals: true });

// ---------- Indexes ----------
// Text search — scoped per owner happens at query time
customerSchema.index({ name: 'text', phone: 'text', email: 'text' });

// Query helpers — always prefix with owner for multi-tenant efficiency
customerSchema.index({ owner: 1, status: 1 });
customerSchema.index({ owner: 1, customerType: 1 });
customerSchema.index({ owner: 1, createdAt: -1 });

// Prevent duplicate phone per owner (same person can't be added twice)
customerSchema.index({ owner: 1, phone: 1 }, { unique: true });

module.exports = mongoose.model('Customer', customerSchema);
