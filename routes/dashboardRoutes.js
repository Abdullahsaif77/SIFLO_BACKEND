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

router.get('/dashboard', authMiddleware, getDashboard);

router.get('/dashboard/today-sales', authMiddleware, getTodaySales);
router.get('/dashboard/today-purchases', authMiddleware, getTodayPurchases);
router.get('/dashboard/today-expenses', authMiddleware, getTodayExpenses);
router.get('/dashboard/today-profit', authMiddleware, getTodayProfit);
router.get('/dashboard/inventory-value', authMiddleware, getInventoryValue);
router.get('/dashboard/receivables', authMiddleware, getReceivables);
router.get('/dashboard/payables', authMiddleware, getPayables);
router.get('/dashboard/cash-balance', authMiddleware, getCashBalance);
router.get('/dashboard/low-stock', authMiddleware, getLowStockProducts);
router.get('/dashboard/recent-sales', authMiddleware, getRecentSales);
router.get('/dashboard/recent-purchases', authMiddleware, getRecentPurchases);

// Chart data
router.get('/dashboard/sales-chart', authMiddleware, getSalesChart);
router.get('/dashboard/profit-chart', authMiddleware, getProfitChart);

module.exports = router;
