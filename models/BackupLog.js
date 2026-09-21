const mongoose = require('mongoose');

const backupLogSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['export', 'import'],
      required: true,
    },

    mode: {
      type: String,
      enum: ['merge', 'replace'],
      default: 'merge',
    },

    filename: {
      type: String,
      trim: true,
      default: '',
    },

    sizeBytes: {
      type: Number,
      default: 0,
    },

    counts: {
      type: Object,
      default: {},
    },

    summary: {
      type: Object,
      default: {},
    },

    status: {
      type: String,
      enum: ['success', 'failed', 'in_progress'],
      default: 'in_progress',
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    errorMessage: {
      type: String,
      trim: true,
      default: '',
    },

    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

backupLogSchema.index({ type: 1, createdAt: -1 });
backupLogSchema.index({ status: 1 });

module.exports = mongoose.model('BackupLog', backupLogSchema);
