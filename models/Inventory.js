// models/Inventory.js
const mongoose = require('mongoose');

const inventorySchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: [true, 'Product is required'],
    },

    currentStock: {
      type: Number,
      required: true,
      min: [0, 'Stock cannot be negative'],
      default: 0,
    },

    minimumStockLevel: {
      type: Number,
      required: true,
      min: [0, 'Minimum stock level cannot be negative'],
      default: 0,
    },

    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    maximumStockLevel: {
      type: Number,
      min: [0, 'Maximum stock level cannot be negative'],
      default: 0,
    },

    costPrice: {
      type: Number,
      min: [0, 'Cost price cannot be negative'],
      default: 0,
    },

    location: {
      type: String,
      trim: true,
      default: 'main-warehouse',
    },

    lastRestockedAt: {
      type: Date,
      default: null,
    },

    lastMovementAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

inventorySchema.virtual('stockValue').get(function () {
  return this.currentStock * this.costPrice;
});

inventorySchema.virtual('stockStatus').get(function () {
  if (this.currentStock === 0) return 'out_of_stock';
  if (this.currentStock <= this.minimumStockLevel) return 'low_stock';
  if (this.maximumStockLevel && this.currentStock >= this.maximumStockLevel) {
    return 'overstock';
  }
  return 'in_stock';
});

inventorySchema.set('toJSON', { virtuals: true });
inventorySchema.set('toObject', { virtuals: true });

// ---------- Indexes ----------
// One inventory record per product, per owner
inventorySchema.index({ owner: 1, product: 1 }, { unique: true });

// List inventory by owner, sorted by lowest stock first
inventorySchema.index({ owner: 1, currentStock: 1 });

// Filter by location per owner
inventorySchema.index({ owner: 1, location: 1 });

// Recent movement tracking per owner
inventorySchema.index({ owner: 1, lastMovementAt: -1 });

module.exports = mongoose.model('Inventory', inventorySchema);
