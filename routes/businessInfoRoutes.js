const express = require('express');
const router = express.Router();
const { body } = require('express-validator');

const { getBusinessInfo, upsertBusinessInfo } = require('../controllers/businessInfoController');
const { authMiddleware } = require('../middlewares/authMiddleware');
const validate = require('../middlewares/validate');

router.get('/', getBusinessInfo);

router.post(
  '/',
  authMiddleware,
  [body('name').notEmpty().withMessage('Business name is required')],
  validate,
  upsertBusinessInfo
);

router.put(
  '/',
  authMiddleware,
  [body('name').notEmpty().withMessage('Business name is required')],
  validate,
  upsertBusinessInfo
);

module.exports = router;
