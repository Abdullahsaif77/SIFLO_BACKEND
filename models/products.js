const mongoose = require("mongoose");

const productSchema = new mongoose.Schema(
  {
    // BASIC INFO
    name: {
      type: String,
      required: [true, "Product name is required"],
      trim: true,
      maxlength: [150, "Product name cannot exceed 150 characters"],
    },

    sku: {
      type: String,
      required: [true, "Product code/SKU is required"],
      unique: true,
      trim: true,
      uppercase: true,
    },

    category: {
      type: String,
      required: [true, "Category is required"],
      trim: true,
    },

    brand: {
      type: String,
      trim: true,
      default: "",
    },

    unit: {
      type: String,
      required: [true, "Unit is required"],
      enum: {
        values: ["pcs", "kg", "g", "ltr", "ml", "box", "pack", "dozen"],
        message: "{VALUE} is not a supported unit",
      },
      default: "pcs",
    },
    // PRICING
    purchasePrice: {
      type: Number,
      required: [true, "Purchase price is required"],
      min: [0, "Purchase price cannot be negative"],
      default: 0,
    },

    sellingPrice: {
      type: Number,
      required: [true, "Selling price is required"],
      min: [0, "Selling price cannot be negative"],
      default: 0,
    },

    wholesalePrice: {
      type: Number,
      min: [0, "Wholesale price cannot be negative"],
      default: 0,
    },
    // STOCK
    minimumStockLevel: {
      type: Number,
      required: [true, "Minimum stock level is required"],
      min: [0, "Minimum stock level cannot be negative"],
      default: 0,
    },

    currentStock: {
      type: Number,
      required: [true, "Current stock is required"],
      min: [0, "Current stock cannot be negative"],
      default: 0,
    },
    // STATUS
    status: {
      type: String,
      enum: {
        values: ["active", "inactive", "discontinued"],
        message: "{VALUE} is not a valid status",
      },
      default: "active",
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Product", productSchema);