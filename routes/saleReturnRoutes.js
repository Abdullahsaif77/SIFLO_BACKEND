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

router.get('/', getReturns);
router.get('/search', searchReturns);
router.get('/sale/:saleId', getReturnsBySale);
router.get('/:id', getReturn);

router.post('/', authMiddleware, createReturn);
router.post('/:id/cancel', authMiddleware, cancelReturn);

module.exports = router;
