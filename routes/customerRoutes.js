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
} = require('../controllers/customerController');
const { authMiddleware } = require('../middlewares/authMiddleware');

router.get('/get-customers', getCustomers);
router.get('/search', searchCustomers);

router.post('/payment', authMiddleware, customerPayments);
router.post('/payment/:paymentId/undo', authMiddleware, undoCustomerPayment);
router.get('/:customerId/payments', getCustomerPaymentHistory);
router.get('/get-customer/:id', getCustomer);

router.post('/create-customer', authMiddleware, createCustomer);
router.put('/update-customer/:id', authMiddleware, updateCustomer);
router.patch('/deactivate-customer/:id/deactivate', authMiddleware, deactivateCustomer);
router.patch('/activate-customer/:id/activate', authMiddleware, activateCustomer);
router.delete('/delete-customer/:id', authMiddleware, deleteCustomer);

module.exports = router;
