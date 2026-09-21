const mongoose = require('mongoose');

const supplierSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Supplier name is required'],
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

    company: {
      type: String,
      trim: true,
      default: '',
      maxlength: [150, 'Company name cannot exceed 150 characters'],
    },

    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    taxNumber: {
      type: String,
      trim: true,
      default: '',
    },

    openingBalance: {
      type: Number,
      default: 0,
      // Positive = you owe supplier (payable)
      // Negative = supplier owes you (advance paid)
    },

    currentBalance: {
      type: Number,
      default: 0,
    },

    creditLimit: {
      type: Number,
      default: 0,
      min: [0, 'Credit limit cannot be negative'],
    },

    supplierType: {
      type: String,
      enum: ['local', 'international', 'wholesale', 'manufacturer'],
      default: 'local',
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

supplierSchema.virtual('outstandingPayable').get(function () {
  return this.currentBalance > 0 ? this.currentBalance : 0;
});

supplierSchema.virtual('advancePaid').get(function () {
  return this.currentBalance < 0 ? Math.abs(this.currentBalance) : 0;
});

supplierSchema.virtual('isOverCreditLimit').get(function () {
  return this.creditLimit > 0 && this.currentBalance > this.creditLimit;
});

supplierSchema.set('toJSON', { virtuals: true });
supplierSchema.set('toObject', { virtuals: true });

// ---------- Indexes ----------
// Text search — scoped per owner at query time
supplierSchema.index({ name: 'text', phone: 'text', email: 'text', company: 'text' });

// Query helpers — always prefix with owner for multi-tenant efficiency
supplierSchema.index({ owner: 1, status: 1 });
supplierSchema.index({ owner: 1, supplierType: 1 });
supplierSchema.index({ owner: 1, createdAt: -1 });

// Prevent duplicate phone per owner
supplierSchema.index({ owner: 1, phone: 1 }, { unique: true });

// Optional: prevent duplicate taxNumber per owner (only when non-empty)
supplierSchema.index(
  { owner: 1, taxNumber: 1 },
  {
    unique: true,
    partialFilterExpression: { taxNumber: { $type: 'string', $ne: '' } },
  }
);

module.exports = mongoose.model('Supplier', supplierSchema);
