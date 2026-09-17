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

router.get('/summary', getProfitSummary);
router.get('/daily', getDailyProfit);
router.get('/monthly', getMonthlyProfit);
router.get('/yearly', getYearlyProfit);
router.get('/product-wise', getProductWiseProfit);
router.get('/sales-vs-profit', getSalesVsProfit);
router.get('/expenses-vs-profit', getExpensesVsProfit);

module.exports = router;
