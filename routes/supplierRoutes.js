const express = require('express');
const router = express.Router();

const {
  createSupplier,
  getSuppliers,
  getSupplier,
  updateSupplier,
  deleteSupplier,
  deactivateSupplier,
  searchSuppliers,
  getPurchaseHistory,
  getPayments,
  getReturns,
  getOutstandingBalance,
  getStatement,
  getLedger,
} = require('../controllers/supplierController');
const { authMiddleware } = require('../middlewares/authMiddleware');

// List + search (must come before /:id)
router.get('/get-suppliers', getSuppliers);
router.get('/search', searchSuppliers);

// Account reports (specific routes before /:id)
router.get('/:supplierId/purchases', getPurchaseHistory);
router.get('/:supplierId/payments', getPayments);
router.get('/:supplierId/returns', getReturns);
router.get('/:supplierId/balance', getOutstandingBalance);
router.get('/:supplierId/statement', getStatement);
router.get('/:supplierId/ledger', getLedger);

// Single supplier (last so it doesn't shadow above)
router.get('/get-supplier/:id', getSupplier);

// Mutations
router.post('/create-supplier', authMiddleware, createSupplier);
router.put('/update-supplier/:id', authMiddleware, updateSupplier);
router.patch('/deactivate-supplier/:id/deactivate', authMiddleware, deactivateSupplier);
router.delete('/delete-supplier/:id', authMiddleware, deleteSupplier);

module.exports = router;
