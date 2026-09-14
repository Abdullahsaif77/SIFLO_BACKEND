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

router.get('/get-purchases', getPurchases);
router.get('/search-purhases', searchPurchases);
router.get('/filter-purchases', filterPurchases);
router.get('/get-purchases/:id', getPurchase);

router.post('/create-purchase/', authMiddleware, createPurchase);
router.post('/:id/cancel-purchase', authMiddleware, cancelPurchase);

module.exports = router;
