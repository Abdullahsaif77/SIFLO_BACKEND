const express = require('express');

const router = express.Router();
const {
  getCustomerPaymentReceipt,
  getSupplierPaymentReceipt,
  getSaleRefundReceipt,
  getPurchaseRefundReceipt,
} = require('../controllers/receiptController');
const { authMiddleware } = require('../middlewares/authMiddleware');

router.get('/customer-payment/:ledgerId', authMiddleware, getCustomerPaymentReceipt);
router.get('/supplier-payment/:ledgerId', authMiddleware, getSupplierPaymentReceipt);
router.get('/sale-refund/:returnId', authMiddleware, getSaleRefundReceipt);
router.get('/purchase-refund/:returnId', authMiddleware, getPurchaseRefundReceipt);

module.exports = router;
