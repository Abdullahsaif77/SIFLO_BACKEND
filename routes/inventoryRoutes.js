const express = require("express");
const router = express.Router();

const {
  createInventory,
  increaseStock,
  decreaseStock,
  adjustStock,
  getInventories,
  getInventoryByProduct,
  getLowStock,
  getOutOfStock,
  getStockHistory,
  getTotalQuantity,
  getInventoryValuation,
} = require("../controllers/inventoryController");

const { authMiddleware } = require("../middlewares/authMiddleware");

// Totals & reports
router.get("/get-inventory", getInventories);
router.get("/low-stock", getLowStock);
router.get("/out-of-stock", getOutOfStock);
router.get("/total-quantity", getTotalQuantity);
router.get("/valuation", getInventoryValuation);
router.get("/product/:productId", getInventoryByProduct);
router.get("/history/:productId", getStockHistory);

// Stock operations
router.post("/create-inventory", authMiddleware, createInventory);
router.post("/increase", authMiddleware, increaseStock);
router.post("/decrease", authMiddleware, decreaseStock);
router.post("/adjust", authMiddleware, adjustStock);

module.exports = router;