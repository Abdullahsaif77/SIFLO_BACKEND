const express = require('express');
const router = express.Router();

const {
  createCustomer,
  getCustomers,
  getCustomer,
  updateCustomer,
  deleteCustomer,
  deactivateCustomer,
  activateCustomer,
  searchCustomers,
  customerPayments,
  undoCustomerPayment,
  getCustomerPaymentHistory,
  getCustomerLedger,
  getCustomerStatement,
  getCustomerOutstanding,
  getCustomerLedgerSummary,
  getCustomerBalanceHistory,
} = require('../controllers/customerController');
const { authMiddleware } = require('../middlewares/authMiddleware');

// ─────────────────────────────────────────────
// LIST + SEARCH
// ─────────────────────────────────────────────
router.get('/get-customers', authMiddleware, getCustomers);
router.get('/search-customers', authMiddleware, searchCustomers);

// ─────────────────────────────────────────────
// PAYMENTS (must be before /:customerId routes)
// ─────────────────────────────────────────────
router.post('/customer-payment/payment', authMiddleware, customerPayments);
router.post('/customer-undo-payment/:paymentId', authMiddleware, undoCustomerPayment);
router.get('/payments-history/:customerId', authMiddleware, getCustomerPaymentHistory);

// ─────────────────────────────────────────────
// LEDGER + REPORTS (must be before /get-customer/:id)
// ─────────────────────────────────────────────
router.get('/customer-ledger/:customerId', authMiddleware, getCustomerLedger);
router.get('/customer-statement/:customerId', authMiddleware, getCustomerStatement);
router.get('/customer-outstanding/:customerId', authMiddleware, getCustomerOutstanding);
router.get('/customer-ledger-summary/:customerId', authMiddleware, getCustomerLedgerSummary);
router.get('/customer-balance-history/:customerId', authMiddleware, getCustomerBalanceHistory);

// ─────────────────────────────────────────────
// SINGLE CUSTOMER
// ─────────────────────────────────────────────
router.get('/get-customer/:id', authMiddleware, getCustomer);

// ─────────────────────────────────────────────
// MUTATIONS
// ─────────────────────────────────────────────
router.post('/create-customer', authMiddleware, createCustomer);
router.put('/update-customer/:id', authMiddleware, updateCustomer);
router.patch('/deactivate-customer/:id/deactivate', authMiddleware, deactivateCustomer);
router.patch('/activate-customer/:id/activate', authMiddleware, activateCustomer);
router.delete('/delete-customer/:id', authMiddleware, deleteCustomer);

module.exports = router;
