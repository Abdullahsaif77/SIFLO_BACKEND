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
router.get('/', getSales);
router.get('/search', searchSales);
router.get('/filter', filterSales);
router.get('/daily', getDailySales);
router.get('/daily-breakdown', getDailyBreakdown);

// Dynamic :id last
router.get('/:id', getSale);
router.post('/', authMiddleware, createSale);
router.post('/:id/cancel', authMiddleware, cancelSale);
router.patch('/:id/status', authMiddleware, updateSaleStatus);

module.exports = router;
