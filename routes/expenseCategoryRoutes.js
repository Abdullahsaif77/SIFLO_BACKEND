const express = require('express');
const router = express.Router();

const {
  createExpenseCategory,
  getExpenseCategories,
  getExpenseCategory,
  updateExpenseCategory,
  deleteExpenseCategory,
  deactivateExpenseCategory,
} = require('../controllers/expenseCategoryController');
const { authMiddleware } = require('../middlewares/authMiddleware');

router.get('/', getExpenseCategories);
router.get('/:id', getExpenseCategory);

router.post('/', authMiddleware, createExpenseCategory);
router.put('/:id', authMiddleware, updateExpenseCategory);
router.patch('/:id/deactivate', authMiddleware, deactivateExpenseCategory);
router.delete('/:id', authMiddleware, deleteExpenseCategory);

module.exports = router;
