const express = require('express');

const router = express.Router();
const { getSaleInvoice, getPurchaseInvoice } = require('../controllers/invoiceController');

router.get('/sale/:saleId', getSaleInvoice);
router.get('/purchase/:purchaseId', getPurchaseInvoice);

module.exports = router;
