const express = require('express');
const router = express.Router();

const {
  createSale,
  getSales,
  getSale,
  searchSales,
  filterSales,
  cancelSale,
  updateSaleStatus,
  getDailySales,
  getDailyBreakdown,
} = require('../controllers/SaleController');
const { authMiddleware } = require('../middlewares/authMiddleware');

// Specific routes first
router.get('/get-sales', authMiddleware, getSales);
router.get('/search-sales', authMiddleware, searchSales);
router.get('/filter-sales', authMiddleware, filterSales);
router.get('/daily-sales', authMiddleware, getDailySales);
router.get('/daily-breakdown-sales', authMiddleware, getDailyBreakdown);

// Dynamic :id last
router.get('/get-sale/:id', authMiddleware, getSale);
router.post('/create-sale', authMiddleware, createSale);
router.post('/cancel-sale/:id', authMiddleware, cancelSale);
router.patch('/status-sale/:id', authMiddleware, updateSaleStatus);

module.exports = router;
