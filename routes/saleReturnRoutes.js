const express = require('express');
const router = express.Router();

const {
  createReturn,
  getReturns,
  getReturn,
  searchReturns,
  cancelReturn,
  getReturnsBySale,
} = require('../controllers/saleReturnController');
const { authMiddleware } = require('../middlewares/authMiddleware');

router.get('/get-salesReturns', authMiddleware, getReturns);
router.get('/search-salesReturns', authMiddleware, searchReturns);
router.get('/sale-returns/by-sale/:saleId', authMiddleware, getReturnsBySale);
router.get('/get-salesReturns/:id', authMiddleware, getReturn);

router.post('/create-salesReturns', authMiddleware, authMiddleware, createReturn);
router.post('/cancel-salesReturns/:id', authMiddleware, authMiddleware, cancelReturn);

module.exports = router;
