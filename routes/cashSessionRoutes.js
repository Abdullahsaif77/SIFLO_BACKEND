const express = require('express');
const router = express.Router();

const {
  openSession,
  getSessions,
  getSession,
  getCurrentSession,
  closeSession,
  reconcileSession,
  getDailyReport,
  deleteSession,
} = require('../controllers/cashSessionController');
const { authMiddleware } = require('../middlewares/authMiddleware');

router.get('/', getSessions);
router.get('/current', getCurrentSession);
router.get('/daily', getDailyReport);
router.get('/:id', getSession);

router.post('/open', authMiddleware, openSession);
router.post('/:id/close', authMiddleware, closeSession);
router.post('/:id/reconcile', authMiddleware, reconcileSession);
router.delete('/:id', authMiddleware, deleteSession);

module.exports = router;
