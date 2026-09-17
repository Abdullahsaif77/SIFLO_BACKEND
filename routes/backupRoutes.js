const fs = require('fs');
const path = require('path');

const express = require('express');
const router = express.Router();
const multer = require('multer');

const {
  exportAll,
  importAll,
  getBackupLogs,
  getBackupLog,
  getDataSummary,
} = require('../controllers/backupController');
const { authMiddleware } = require('../middlewares/authMiddleware');

// Ensure uploads folder exists
const uploadDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Multer: accept only JSON, max 100MB
const upload = multer({
  dest: uploadDir,
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/json' || file.originalname.endsWith('.json')) {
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
