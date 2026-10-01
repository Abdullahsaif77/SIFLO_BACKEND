const path = require('path');

const express = require('express');
const multer = require('multer');

const {
  exportAll,
  importAll,
  getBackupLogs,
  getBackupLog,
  getDataSummary,
} = require('../controllers/backupController');
const { authMiddleware } = require('../middlewares/authMiddleware');

const router = express.Router();

// Use Vercel's temporary filesystem for uploaded backup files.
// On Vercel: /tmp
// Locally: ./uploads
const uploadDir = process.env.VERCEL ? '/tmp/siflo-uploads' : path.join(__dirname, '..', 'uploads');

// Multer: accept only JSON, max 100MB
const upload = multer({
  dest: uploadDir,
  limits: {
    fileSize: 100 * 1024 * 1024,
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/json' || file.originalname.toLowerCase().endsWith('.json')) {
      cb(null, true);
    } else {
      cb(new Error('Only .json files allowed'));
    }
  },
});

// Routes
router.get('/export', authMiddleware, exportAll);
router.post('/import', authMiddleware, upload.single('file'), importAll);
router.get('/summary', authMiddleware, getDataSummary);
router.get('/logs', authMiddleware, getBackupLogs);
router.get('/logs/:id', authMiddleware, getBackupLog);

module.exports = router;
