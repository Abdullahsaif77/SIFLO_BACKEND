const express = require('express');

const router = express.Router();
const {
  getCustomerPaymentReceipt,
  getSupplierPaymentReceipt,
  getSaleRefundReceipt,
  getPurchaseRefundReceipt,
} = require('../controllers/receiptController');

router.get('/customer-payment/:ledgerId', getCustomerPaymentReceipt);
router.get('/supplier-payment/:ledgerId', getSupplierPaymentReceipt);
router.get('/sale-refund/:returnId', getSaleRefundReceipt);
router.get('/purchase-refund/:returnId', getPurchaseRefundReceipt);

module.exports = router;
