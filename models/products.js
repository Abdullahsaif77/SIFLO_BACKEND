const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
  {
    // BASIC INFO
    name: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
      maxlength: [150, 'Product name cannot exceed 150 characters'],
    },

    sku: {
      type: String,
      required: [true, 'Product code/SKU is required'],
      trim: true,
      uppercase: true,
    },

    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: [true, 'Category is required'],
    },

    brand: {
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

    unit: {
      type: String,
      required: [true, 'Unit is required'],
      enum: {
        values: ['pcs', 'kg', 'g', 'ltr', 'ml', 'box', 'pack', 'dozen'],
        message: '{VALUE} is not a supported unit',
      },
      default: 'pcs',
    },

    // PRICING
    purchasePrice: {
      type: Number,
      required: [true, 'Purchase price is required'],
      min: [0, 'Purchase price cannot be negative'],
      default: 0,
    },

    sellingPrice: {
      type: Number,
      required: [true, 'Selling price is required'],
      min: [0, 'Selling price cannot be negative'],
      default: 0,
    },

    wholesalePrice: {
      type: Number,
      min: [0, 'Wholesale price cannot be negative'],
      default: 0,
    },

    // STOCK
    currentStock: {
      type: Number,
      min: [0, 'Current stock cannot be negative'],
      default: 0,
    },

    minimumStockLevel: {
      type: Number,
      required: [true, 'Minimum stock level is required'],
      min: [0, 'Minimum stock level cannot be negative'],
      default: 0,
    },

    // STATUS
    status: {
      type: String,
      enum: {
        values: ['active', 'inactive', 'discontinued'],
        message: '{VALUE} is not a valid status',
      },
      default: 'active',
    },
  },
  { timestamps: true }
);

// ---------- Indexes ----------
// Text search — name, sku, brand (scoped to owner at query time)
productSchema.index({ name: 'text', sku: 'text', brand: 'text' });

// Query helpers — always prefix with owner for multi-tenant efficiency
productSchema.index({ owner: 1, category: 1 });
productSchema.index({ owner: 1, status: 1 });
productSchema.index({ owner: 1, createdAt: -1 });

// Low-stock helper
productSchema.index({ owner: 1, currentStock: 1, minimumStockLevel: 1 });

// Prevent duplicate SKU per owner — SKUs are scoped to each user's catalog
productSchema.index({ owner: 1, sku: 1 }, { unique: true });

module.exports = mongoose.model('Product', productSchema);
