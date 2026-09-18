const express = require('express');
const router = express.Router();

const {
  createExpenseCategory,
  getExpenseCategories,
  getExpenseCategory,
  updateExpenseCategory,
  deleteExpenseCategory,
  deactivateExpenseCategory,
  activateExpenseCategory,
} = require('../controllers/expenseCategoryController');
const { authMiddleware } = require('../middlewares/authMiddleware');

router.get('/get-expenseCategories', getExpenseCategories);
router.get('/get-expenseCatgorey/:id', getExpenseCategory);

router.post('/create-expenseCategory', authMiddleware, createExpenseCategory);
router.put('/update-expenseCategory/:id', authMiddleware, updateExpenseCategory);
router.patch('/deactivate-expenseCategory/:id', authMiddleware, deactivateExpenseCategory);
router.patch('/activate-expenseCategory/:id', authMiddleware, activateExpenseCategory);
router.delete('/delete-expenseCategory/:id', authMiddleware, deleteExpenseCategory);

module.exports = router;
