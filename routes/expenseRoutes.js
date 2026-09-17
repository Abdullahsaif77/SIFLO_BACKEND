const express = require('express');
const router = express.Router();

const {
  createExpense,
  getExpenses,
  getExpense,
  searchExpenses,
  updateExpense,
  deleteExpense,
  cancelExpense,
  getExpenseStats,
} = require('../controllers/expenseController');
const { authMiddleware } = require('../middlewares/authMiddleware');

// Specific routes first
router.get('/', getExpenses);
router.get('/search', searchExpenses);
router.get('/stats', getExpenseStats);

// Single
router.get('/:id', getExpense);

// Mutations
router.post('/', authMiddleware, createExpense);
router.put('/:id', authMiddleware, updateExpense);
router.patch('/:id/cancel', authMiddleware, cancelExpense);
router.delete('/:id', authMiddleware, deleteExpense);

module.exports = router;
