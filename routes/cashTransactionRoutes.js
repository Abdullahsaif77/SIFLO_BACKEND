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
router.get('/', getTransactions);
router.get('/search', searchTransactions);
router.get('/summary', getCashSummary);
router.get('/balance', getCashBalance);
router.get('/session/:sessionId', getTransactionsBySession);
router.get('/:id', getTransaction);

// Actions
router.post('/adjustment', authMiddleware, createAdjustment);

module.exports = router;
