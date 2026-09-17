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
router.get('/get-sales', getSales);
router.get('/search-sales', searchSales);
router.get('/filter-sales', filterSales);
router.get('/daily-sales', getDailySales);
router.get('/daily-breakdown-sales', getDailyBreakdown);

// Dynamic :id last
router.get('/get-sale/:id', getSale);
router.post('/create-sale', authMiddleware, createSale);
router.post('/cancel-sale/:id', authMiddleware, cancelSale);
router.patch('/status-sale/:id', authMiddleware, updateSaleStatus);

module.exports = router;
