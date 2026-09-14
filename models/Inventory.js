const mongoose = require("mongoose");

const inventorySchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: [true, "Product is required"],
      unique: true,
    },
    currentStock: {
      type: Number,
      required: true,
      min: [0, "Stock cannot be negative"],
      default: 0,
    },
    minimumStockLevel: {
      type: Number,
      required: true,
      min: [0, "Minimum stock level cannot be negative"],
      default: 0,
    },
    maximumStockLevel: {
      type: Number,
      min: [0, "Maximum stock level cannot be negative"],
      default: 0,
    },
    costPrice: {
      type: Number,
      min: [0, "Cost price cannot be negative"],
      default: 0,
    },
    location: {
      type: String,
      trim: true,
      default: "main-warehouse",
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

inventorySchema.virtual("stockValue").get(function () {
  return this.currentStock * this.costPrice;
});

inventorySchema.virtual("stockStatus").get(function () {
  if (this.currentStock === 0) return "out_of_stock";
  if (this.currentStock <= this.minimumStockLevel) return "low_stock";
  if (this.maximumStockLevel && this.currentStock >= this.maximumStockLevel) {
    return "overstock";
  }
  return "in_stock";
});

inventorySchema.set("toJSON", { virtuals: true });
inventorySchema.set("toObject", { virtuals: true });

inventorySchema.index({ currentStock: 1 });

module.exports = mongoose.model("Inventory", inventorySchema);