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
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const purchaseReturnSchema = new mongoose.Schema(
  {
    returnNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },

    purchase: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Purchase',
      required: true,
    },

    invoiceNumber: {
      type: String,
      trim: true,
      default: '',
    },

    supplier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      required: true,
    },

    supplierName: {
      type: String,
      trim: true,
      default: '',
    },

    supplierPhone: {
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
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    totalReturnAmount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    creditAdjustment: {
      type: Number,
      default: 0,
      min: 0,
    },

    cashRefundReceived: {
      type: Number,
      default: 0,
      min: 0,
    },

    refundMethod: {
      type: String,
      enum: ['cash', 'bank', 'credit_note', 'exchange', 'no_refund'],
      default: 'credit_note',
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
      default: false,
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

purchaseReturnSchema.index({ purchase: 1, createdAt: -1 });
purchaseReturnSchema.index({ supplier: 1, createdAt: -1 });
purchaseReturnSchema.index({ returnNumber: 1 });
purchaseReturnSchema.index({ owner: 1, returnNumber: 1 }, { unique: true });

module.exports = mongoose.model('PurchaseReturn', purchaseReturnSchema);
