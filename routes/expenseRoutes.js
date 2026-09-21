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
router.get('/get-expenses', authMiddleware, getExpenses);
router.get('/search-expenses', authMiddleware, searchExpenses);
router.get('/stats-expenses', authMiddleware, getExpenseStats);

// Single
router.get('/getexpense/:id', authMiddleware, getExpense);

// Mutations
router.post('/create-expenses', authMiddleware, createExpense);
router.put('/update-expenses/:id', authMiddleware, updateExpense);
router.patch('/cancel-expenses/:id', authMiddleware, cancelExpense);
router.delete('/delete-expenses/:id', authMiddleware, deleteExpense);

module.exports = router;
