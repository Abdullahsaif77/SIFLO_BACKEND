const mongoose = require('mongoose');

const returnItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    name: { type: String, trim: true, default: '' },
    sku: { type: String, trim: true, default: '' },
    quantity: {
      type: Number,
      required: true,
      min: [0.0001, 'Quantity must be positive'],
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    // ✅ FIX: snapshot cost price from original sale item so COGS can be reduced on return
    costPrice: {
      type: Number,
      required: [true, 'Cost price is required'],
      min: [0, 'Cost price cannot be negative'],
      default: 0,
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const saleReturnSchema = new mongoose.Schema(
  {
    returnNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },

    sale: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Sale',
      required: true,
    },

    invoiceNumber: {
      type: String,
      trim: true,
      default: '',
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      default: null,
    },

    customerName: {
      type: String,
      trim: true,
      default: '',
    },

    customerPhone: {
      type: String,
      trim: true,
      default: '',
    },

    items: {
      type: [returnItemSchema],
      validate: {
        validator: v => Array.isArray(v) && v.length > 0,
        message: 'Return must have at least one item',
      },
    },

    totalReturnAmount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    refundAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    creditAdjustment: {
      type: Number,
      default: 0,
      min: 0,
    },

    refundMethod: {
      type: String,
      enum: ['cash', 'bank', 'credit_note', 'exchange', 'no_refund'],
      default: 'cash',
    },

    reason: {
      type: String,
      trim: true,
      default: '',
    },

    notes: {
      type: String,
      trim: true,
      default: '',
    },

    restock: {
      type: Boolean,
      default: true,
    },

    status: {
      type: String,
      enum: ['completed', 'cancelled'],
      default: 'completed',
    },

    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

saleReturnSchema.index({ sale: 1, createdAt: -1 });
saleReturnSchema.index({ customer: 1, createdAt: -1 });
saleReturnSchema.index({ returnNumber: 1 });
saleReturnSchema.index({ owner: 1, returnNumber: 1 }, { unique: true });

module.exports = mongoose.model('SaleReturn', saleReturnSchema);
