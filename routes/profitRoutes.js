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
const { authMiddleware } = require('../middlewares/authMiddleware');

router.get('/profit-summary', authMiddleware, getProfitSummary);
router.get('/profit-daily', authMiddleware, getDailyProfit);
router.get('/profit-monthly', authMiddleware, getMonthlyProfit);
router.get('/profit-yearly', authMiddleware, getYearlyProfit);
router.get('/profit-product-wise', authMiddleware, getProductWiseProfit);
router.get('/profit-sales-vs-profit', authMiddleware, getSalesVsProfit);
router.get('/profit-expenses-vs-profit', authMiddleware, getExpensesVsProfit);

module.exports = router;
