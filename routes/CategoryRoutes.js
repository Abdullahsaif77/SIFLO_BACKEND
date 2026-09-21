const express = require('express');
const router = express.Router();

const {
  createCategory,
  getCategories,
  getCategory,
  updateCategory,
  deleteCategory,
  searchCategories,
} = require('../controllers/CategoryControllers');
const { authMiddleware } = require('../middlewares/authMiddleware');

router.get('/getCategories', getCategories);
router.get('/categories/search', searchCategories);
router.get('/getCategory/:id', getCategory);

router.post('/create-category', authMiddleware, createCategory);
router.put('/update-category/:id', authMiddleware, updateCategory);
router.delete('/delete-category/:id', authMiddleware, deleteCategory);

module.exports = router;
