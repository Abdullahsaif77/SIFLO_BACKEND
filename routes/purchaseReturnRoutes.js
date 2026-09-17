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

router.get('/', getPurchaseReturns);
router.get('/search', searchPurchaseReturns);
router.get('/purchase/:purchaseId', getReturnsByPurchase);
router.get('/:id', getPurchaseReturn);

router.post('/', authMiddleware, createPurchaseReturn);
router.post('/:id/cancel', authMiddleware, cancelPurchaseReturn);

module.exports = router;
