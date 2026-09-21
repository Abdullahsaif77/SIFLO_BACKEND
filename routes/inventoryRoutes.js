const express = require('express');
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
} = require('../controllers/inventoryController');
const { authMiddleware } = require('../middlewares/authMiddleware');

// Totals & reports
router.get('/get-inventory', authMiddleware, getInventories);
router.get('/low-stock', authMiddleware, getLowStock);
router.get('/out-of-stock', authMiddleware, getOutOfStock);
router.get('/total-quantity', authMiddleware, getTotalQuantity);
router.get('/valuation', authMiddleware, getInventoryValuation);
router.get('/inventory/product/:productId', authMiddleware, getInventoryByProduct);
router.get('/inventory/history/:productId', authMiddleware, getStockHistory);

// Stock operations
router.post('/inventory/adjust', authMiddleware, adjustStock);

module.exports = router;
