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

router.get('/get-returnPurchases', getPurchaseReturns);
router.get('/search-returnPurchases', searchPurchaseReturns);
router.get('/get-returnPurchase/:purchaseId', getReturnsByPurchase);
router.get('/get-returnPurchases/:id', getPurchaseReturn);

router.post('/create-returnPurchase', authMiddleware, createPurchaseReturn);
router.post('/cancel-returnPurchases/:id', authMiddleware, cancelPurchaseReturn);

module.exports = router;
