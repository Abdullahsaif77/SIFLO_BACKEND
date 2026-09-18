const express = require('express');
const router = express.Router();

const {
  createAdjustment,
  getTransactions,
  getTransaction,
  getTransactionsBySession,
  getCashBalance,
  getCashSummary,
  searchTransactions,
} = require('../controllers/cashTransactionController');
const { authMiddleware } = require('../middlewares/authMiddleware');

// Specific routes first
router.get('/get-transactions', getTransactions);
router.get('/search-transactions', searchTransactions);
router.get('/summary-transactions', getCashSummary);
router.get('/balance-transactions', getCashBalance);
router.get('/session-transactions/:sessionId', getTransactionsBySession);
router.get('/get-transaction/:id', getTransaction);

// Actions
router.post('/adjustment-transaction', authMiddleware, createAdjustment);

module.exports = router;
