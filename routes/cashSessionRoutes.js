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

router.get('/get-sessions', getSessions);
router.get('/current-sessions', getCurrentSession);
router.get('/daily-sessions', getDailyReport);
router.get('/get-session/:id', getSession);

router.post('/open-session', authMiddleware, openSession);
router.post('/close-session/:id', authMiddleware, closeSession);
router.post('/reconcile-session/:id', authMiddleware, reconcileSession);
router.delete('/delete-sessions/:id', authMiddleware, deleteSession);

module.exports = router;
