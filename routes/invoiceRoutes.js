const express = require('express');

const router = express.Router();
const { getSaleInvoice, getPurchaseInvoice } = require('../controllers/invoiceController');
const { authMiddleware } = require('../middlewares/authMiddleware');

router.get('/sale-invoice/:saleId', authMiddleware, getSaleInvoice);
router.get('/purchase/:purchaseId', authMiddleware, getPurchaseInvoice);

module.exports = router;
