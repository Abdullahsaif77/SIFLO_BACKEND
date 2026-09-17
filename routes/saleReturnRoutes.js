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

router.get('/get-salesReturns', getReturns);
router.get('/search-salesReturns', searchReturns);
router.get('/sale/:saleId', getReturnsBySale);
router.get('/get-salesReturns/:id', getReturn);

router.post('/create-salesReturns', authMiddleware, createReturn);
router.post('/cancel-salesReturns/:id', authMiddleware, cancelReturn);

module.exports = router;
