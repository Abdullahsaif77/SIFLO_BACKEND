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
router.get('/get-transactions', authMiddleware, getTransactions);
router.get('/search-transactions', authMiddleware, searchTransactions);
router.get('/summary-transactions', authMiddleware, getCashSummary);
router.get('/balance-transactions', authMiddleware, getCashBalance);
router.get('/session-transactions/:sessionId', authMiddleware, getTransactionsBySession);
router.get('/get-transaction/:id', authMiddleware, getTransaction);

// Actions
router.post('/adjustment-transaction', authMiddleware, createAdjustment);

module.exports = router;
