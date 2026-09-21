const express = require('express');
const router = express.Router();

const {
  createPurchaseReturn,
  getPurchaseReturns,
  getPurchaseReturn,
  searchPurchaseReturns,
  cancelPurchaseReturn,
  getReturnsByPurchase,
} = require('../controllers/purchaseReturnController');
const { authMiddleware } = require('../middlewares/authMiddleware');

router.get('/get-returnPurchases', authMiddleware, getPurchaseReturns);
router.get('/search-returnPurchases', authMiddleware, searchPurchaseReturns);
router.get('/get-returnPurchase/:purchaseId', authMiddleware, getReturnsByPurchase);
router.get('/get-returnPurchases/:id', authMiddleware, getPurchaseReturn);

router.post('/create-returnPurchase', authMiddleware, createPurchaseReturn);
router.post('/cancel-returnPurchases/:id', authMiddleware, cancelPurchaseReturn);

module.exports = router;
