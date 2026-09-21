const express = require('express');
const router = express.Router();

const {
  createPurchase,
  getPurchases,
  getPurchase,
  searchPurchases,
  filterPurchases,
  cancelPurchase,
} = require('../controllers/purchaseController');
const { authMiddleware } = require('../middlewares/authMiddleware');

router.get('/get-purchases', authMiddleware, getPurchases);
router.get('/search-purhases', authMiddleware, searchPurchases);
router.get('/filter-purchases', authMiddleware, filterPurchases);
router.get('/get-purchase/:id', authMiddleware, getPurchase);

router.post('/create-purchase', authMiddleware, createPurchase);
router.post('/:id/cancel-purchase', authMiddleware, cancelPurchase);

module.exports = router;
