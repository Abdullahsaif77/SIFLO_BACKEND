const express = require('express');
const router = express.Router();

const {
  createProduct,
  getProducts,
  getProduct,
  updateProduct,
  deleteProduct,
  deactivateProduct,
  searchProducts,
} = require('../controllers/ProductsControllers');
const { authMiddleware } = require('../middlewares/authMiddleware');

router.get('/getProducts', getProducts);
router.get('/search', searchProducts);
router.get('/getProduct/:id', getProduct);

// PROTECTED (admin)
router.post('/create-products', authMiddleware, createProduct);
router.put('/update-product/:id', authMiddleware, updateProduct);
router.patch('/:id/deactivate', authMiddleware, deactivateProduct);
router.delete('/delete-product/:id', authMiddleware, deleteProduct);

module.exports = router;
