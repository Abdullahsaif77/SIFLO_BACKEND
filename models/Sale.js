const mongoose = require('mongoose');

const saleItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: [true, 'Product is required'],
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    sku: {
      type: String,
      trim: true,
      default: '',
    },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required'],
      min: [0.0001, 'Quantity must be positive'],
    },

    // ✅ FIX: required — snapshotted from product.purchasePrice at sale time
    costPrice: {
      type: Number,
      required: [true, 'Cost price is required'],
      min: [0, 'Cost price cannot be negative'],
    },

    price: {
      type: Number,
      required: [true, 'Unit price is required'],
      min: [0, 'Price cannot be negative'],
    },

    discount: {
      type: Number,
      default: 0,
      min: [0, 'Item discount cannot be negative'],
    },

    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },

    // ✅ FIX: required — computed as (price - costPrice) * qty - discount
    profit: {
      type: Number,
      required: [true, 'Profit is required'],
    },
  },
  { _id: false }
);

const saleSchema = new mongoose.Schema(
  {
    invoiceNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },

    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      default: null,
    },

    customerName: {
      type: String,
      trim: true,
      default: 'Walk-in Customer',
    },

    customerPhone: {
      type: String,
      trim: true,
      default: '',
    },

    items: {
      type: [saleItemSchema],
      validate: {
        validator: v => Array.isArray(v) && v.length > 0,
        message: 'Sale must have at least one item',
      },
    },

    subtotal: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    // ✅ FIX: required — sum of (item.costPrice * item.quantity)
    totalCost: {
      type: Number,
      required: [true, 'Total cost is required'],
      min: 0,
    },

    // ✅ FIX: required — sum of item.profit, minus order-level discount
    totalProfit: {
      type: Number,
      required: [true, 'Total profit is required'],
    },

    // ✅ FIX: required — (totalProfit / grandTotal) * 100
    profitMargin: {
      type: Number,
      required: [true, 'Profit margin is required'],
    },

    discount: {
      type: Number,
      default: 0,
      min: [0, 'Discount cannot be negative'],
    },

    discountType: {
      type: String,
      enum: ['fixed', 'percent'],
      default: 'fixed',
    },

    tax: {
      type: Number,
      default: 0,
      min: 0,
    },

    grandTotal: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    paidAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    remainingAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    paymentMethod: {
      type: String,
      enum: ['cash', 'card', 'bank', 'credit', 'other'],
      default: 'cash',
    },

    saleType: {
      type: String,
      enum: ['cash', 'credit', 'partial'],
      default: 'cash',
    },

    paymentStatus: {
      type: String,
      enum: ['paid', 'partial', 'unpaid'],
      default: 'paid',
    },

    notes: {
      type: String,
      trim: true,
      default: '',
    },

    cashier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    status: {
      type: String,
      enum: ['completed', 'cancelled', 'returned'],
      default: 'completed',
    },
  },
  { timestamps: true }
);

saleSchema.index({ customer: 1, createdAt: -1 });
saleSchema.index({ invoiceNumber: 1 });
saleSchema.index({ paymentStatus: 1 });
saleSchema.index({ createdAt: -1 });
saleSchema.index({ createdAt: -1, status: 1 });
saleSchema.index({ 'items.product': 1 });
saleSchema.index({ owner: 1, invoiceNumber: 1 }, { unique: true });

module.exports = mongoose.model('Sale', saleSchema);
