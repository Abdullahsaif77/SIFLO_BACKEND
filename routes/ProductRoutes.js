const express = require('express');
const router = express.Router();

const {
  createProduct,
  getProducts,
  getProduct,
  updateProduct,
  deleteProduct,
  deactivateProduct,
  activateProduct,
  searchProducts,
} = require('../controllers/ProductsControllers');
const { authMiddleware } = require('../middlewares/authMiddleware');

router.get('/getProducts', authMiddleware, getProducts);
router.get('/search-Products', authMiddleware, searchProducts);
router.get('/getProduct/:id', authMiddleware, getProduct);

// PROTECTED (admin)
router.post('/create-products', authMiddleware, createProduct);
router.put('/update-product/:id', authMiddleware, updateProduct);
router.patch('/deactivate-Products/:id', authMiddleware, deactivateProduct);
router.patch('/activate-Products/:id', authMiddleware, activateProduct);
router.delete('/delete-product/:id', authMiddleware, deleteProduct);

module.exports = router;
