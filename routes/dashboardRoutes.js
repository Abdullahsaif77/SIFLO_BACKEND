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

router.get('/', getDashboard);

router.get('/today-sales', getTodaySales);
router.get('/today-purchases', getTodayPurchases);
router.get('/today-expenses', getTodayExpenses);
router.get('/today-profit', getTodayProfit);
router.get('/inventory-value', getInventoryValue);
router.get('/receivables', getReceivables);
router.get('/payables', getPayables);
router.get('/cash-balance', getCashBalance);
router.get('/low-stock', getLowStockProducts);
router.get('/recent-sales', getRecentSales);
router.get('/recent-purchases', getRecentPurchases);

// Chart data
router.get('/sales-chart', getSalesChart);
router.get('/profit-chart', getProfitChart);

module.exports = router;
