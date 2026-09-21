// models/Brand.js
const mongoose = require('mongoose');

const brandSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Brand name is required'],
      trim: true,
      minlength: [2, 'Brand name must be at least 2 characters'],
      maxlength: [80, 'Brand name cannot exceed 80 characters'],
    },

    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Description cannot exceed 500 characters'],
    },

    logo: {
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

    status: {
      type: String,
      enum: {
        values: ['active', 'inactive'],
        message: '{VALUE} is not a valid status',
      },
      default: 'active',
    },
  },
  { timestamps: true }
);

// ---------- Indexes ----------
// Brand name is unique per owner, not globally
brandSchema.index({ owner: 1, name: 1 }, { unique: true });

// Query helper — list brands by owner + status
brandSchema.index({ owner: 1, status: 1 });

// Default sort — newest first, per owner
brandSchema.index({ owner: 1, createdAt: -1 });

module.exports = mongoose.model('Brand', brandSchema);
