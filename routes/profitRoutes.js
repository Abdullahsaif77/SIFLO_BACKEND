const express = require('express');
const router = express.Router();

const {
  getDailyProfit,
  getMonthlyProfit,
  getYearlyProfit,
  getProductWiseProfit,
  getSalesVsProfit,
  getExpensesVsProfit,
  getProfitSummary,
} = require('../controllers/profitController');

router.get('/profit-summary', getProfitSummary);
router.get('/profit-daily', getDailyProfit);
router.get('/profit-monthly', getMonthlyProfit);
router.get('/profit-yearly', getYearlyProfit);
router.get('/profit-product-wise', getProductWiseProfit);
router.get('/profit-sales-vs-profit', getSalesVsProfit);
router.get('/profit-expenses-vs-profit', getExpensesVsProfit);

module.exports = router;
