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

router.get('/getSuppliers', getSuppliers);
router.get('/supplier/search', searchSuppliers);

router.post('/supplier/payment', authMiddleware, supplierPayments);
router.post('/payment/:paymentId/undo', authMiddleware, undoSupplierPayment);

router.get('/:supplierId/purchases', getPurchaseHistory);
router.get('/:supplierId/payments', getSupplierPaymentHistory);
router.get('/:supplierId/returns', getReturns);
router.get('/:supplierId/balance', getOutstandingBalance);
router.get('/:supplierId/statement', getStatement);
router.get('/:supplierId/ledger', getLedger);

router.get('/get-supplier/:id', getSupplier);

router.post('/create-supplier', authMiddleware, createSupplier);
router.put('/update-supplier/:id', authMiddleware, updateSupplier);
router.patch('/deactivate-supplier/:id/deactivate', authMiddleware, deactivateSupplier);
router.patch('/activate-supplier/:id/activate', authMiddleware, activateSupplier);
router.delete('/delete-supplier/:id', authMiddleware, deleteSupplier);

router.get('/:supplierId/ledger-summary', getSupplierLedgerSummary);
router.get('/:supplierId/balance-history', getSupplierBalanceHistory);

module.exports = router;
