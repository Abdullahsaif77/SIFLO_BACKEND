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
router.get('/get-customers', getCustomers);
router.get('/search', searchCustomers);

// ─────────────────────────────────────────────
// PAYMENTS (must be before /:customerId routes)
// ─────────────────────────────────────────────
router.post('/customer-payment/payment', authMiddleware, customerPayments);
router.post('/customer-undo-payment/:paymentId', authMiddleware, undoCustomerPayment);
router.get('/payments-history/:customerId', getCustomerPaymentHistory);

// ─────────────────────────────────────────────
// LEDGER + REPORTS (must be before /get-customer/:id)
// ─────────────────────────────────────────────
router.get('/customer-ledger/:customerId', getCustomerLedger);
router.get('/customer-statement/:customerId', getCustomerStatement);
router.get('/customer-outstanding/:customerId', getCustomerOutstanding);
router.get('/customer-ledger-summary/:customerId', getCustomerLedgerSummary);
router.get('/customer-balance-history/:customerId', getCustomerBalanceHistory);

// ─────────────────────────────────────────────
// SINGLE CUSTOMER
// ─────────────────────────────────────────────
router.get('/get-customer/:id', getCustomer);

// ─────────────────────────────────────────────
// MUTATIONS
// ─────────────────────────────────────────────
router.post('/create-customer', authMiddleware, createCustomer);
router.put('/update-customer/:id', authMiddleware, updateCustomer);
router.patch('/deactivate-customer/:id/deactivate', authMiddleware, deactivateCustomer);
router.patch('/activate-customer/:id/activate', authMiddleware, activateCustomer);
router.delete('/delete-customer/:id', authMiddleware, deleteCustomer);

module.exports = router;
