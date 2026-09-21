// models/Category.js
const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Category name is required'],
      trim: true,
      minlength: [2, 'Category name must be at least 2 characters'],
      maxlength: [80, 'Category name cannot exceed 80 characters'],
    },

    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Description cannot exceed 500 characters'],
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
// Category name is unique per owner, not globally
categorySchema.index({ owner: 1, name: 1 }, { unique: true });

// Query helper — list categories by owner + status
categorySchema.index({ owner: 1, status: 1 });

// Default sort — newest first, per owner
categorySchema.index({ owner: 1, createdAt: -1 });

module.exports = mongoose.model('Category', categorySchema);
