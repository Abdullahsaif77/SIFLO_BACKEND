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
  forceDeleteSession,
} = require('../controllers/cashSessionController');
const { authMiddleware } = require('../middlewares/authMiddleware');

router.get('/get-sessions', authMiddleware, getSessions);
router.get('/current-sessions', authMiddleware, getCurrentSession);
router.get('/daily-sessions', authMiddleware, getDailyReport);
router.get('/get-session/:id', authMiddleware, getSession);

router.post('/open-session', authMiddleware, openSession);
router.post('/close-session/:id', authMiddleware, closeSession);
router.post('/reconcile-session/:id', authMiddleware, reconcileSession);
router.delete('/delete-sessions/:id', authMiddleware, deleteSession);
router.delete('/force-delete-session/:id', authMiddleware, forceDeleteSession);

module.exports = router;
