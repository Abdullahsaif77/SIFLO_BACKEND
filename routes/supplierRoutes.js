const express = require('express');
const router = express.Router();

const {
  createSupplier,
  getSuppliers,
  getSupplier,
  updateSupplier,
  deleteSupplier,
  deactivateSupplier,
  activateSupplier,
  searchSuppliers,
  getPurchaseHistory,
  getPayments,
  getReturns,
  getOutstandingBalance,
  getStatement,
  getLedger,
  supplierPayments,
  getSupplierPaymentHistory,
  undoSupplierPayment,
  getSupplierLedgerSummary,
  getSupplierBalanceHistory,
} = require('../controllers/supplierController');
const { authMiddleware } = require('../middlewares/authMiddleware');

router.get('/getSuppliers', authMiddleware, getSuppliers);
router.get('/supplier/search', authMiddleware, searchSuppliers);

router.post('/supplier/payment', authMiddleware, supplierPayments);
router.post('/payment/:paymentId/undo', authMiddleware, undoSupplierPayment);

router.get('/:supplierId/purchases', authMiddleware, getPurchaseHistory);
router.get('/:supplierId/payments', authMiddleware, getSupplierPaymentHistory);
router.get('/:supplierId/returns', authMiddleware, getReturns);
router.get('/:supplierId/balance', authMiddleware, getOutstandingBalance);
router.get('/:supplierId/statement', authMiddleware, getStatement);
router.get('/:supplierId/ledger', authMiddleware, getLedger);

router.get('/get-supplier/:id', authMiddleware, getSupplier);

router.post('/create-supplier', authMiddleware, createSupplier);
router.put('/update-supplier/:id', authMiddleware, updateSupplier);
router.patch('/deactivate-supplier/:id/deactivate', authMiddleware, deactivateSupplier);
router.patch('/activate-supplier/:id/activate', authMiddleware, activateSupplier);
router.delete('/delete-supplier/:id', authMiddleware, deleteSupplier);

router.get('/:supplierId/ledger-summary', authMiddleware, getSupplierLedgerSummary);
router.get('/:supplierId/balance-history', authMiddleware, getSupplierBalanceHistory);

module.exports = router;
