const express = require('express');
const router = express.Router();

const {
  getDashboard,
  getTodaySales,
  getTodayPurchases,
  getTodayExpenses,
  getTodayProfit,
  getInventoryValue,
  getReceivables,
  getPayables,
  getCashBalance,
  getLowStockProducts,
  getRecentSales,
  getRecentPurchases,
  getSalesChart,
  getProfitChart,
} = require('../controllers/dashboardController');
const { authMiddleware } = require('../middlewares/authMiddleware');

router.get('/', authMiddleware, getDashboard);

router.get('/today-sales', authMiddleware, getTodaySales);
router.get('/today-purchases', authMiddleware, getTodayPurchases);
router.get('/today-expenses', authMiddleware, getTodayExpenses);
router.get('/today-profit', authMiddleware, getTodayProfit);
router.get('/inventory-value', authMiddleware, getInventoryValue);
router.get('/receivables', authMiddleware, getReceivables);
router.get('/payables', authMiddleware, getPayables);
router.get('/cash-balance', authMiddleware, getCashBalance);
router.get('/low-stock', authMiddleware, getLowStockProducts);
router.get('/recent-sales', authMiddleware, getRecentSales);
router.get('/recent-purchases', authMiddleware, getRecentPurchases);

// Chart data
router.get('/sales-chart', authMiddleware, getSalesChart);
router.get('/profit-chart', authMiddleware, getProfitChart);

module.exports = router;
