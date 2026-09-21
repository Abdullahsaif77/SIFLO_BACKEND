const fs = require('fs');
const path = require('path');

const mongoose = require('mongoose');

const BackupLog = require('../models/BackupLog');
const { COLLECTIONS, mergeCollection } = require('../utils/exportImport');

// ─────────────────────────────────────────────
// EXPORT ALL — download JSON of all data
// GET /api/backup/export
// ─────────────────────────────────────────────
const exportAll = async (req, res) => {
  const log = await BackupLog.create({
    type: 'export',
    mode: 'merge',
    status: 'in_progress',
    owner: req.user._id,
    performedBy: req.user ? req.user._id : null,
  });

  try {
    const data = {};
    const counts = {};

    for (const name of COLLECTIONS) {
      try {
        const Model = mongoose.model(name);
        const docs = await Model.find().lean();
        data[name] = docs;
        counts[name] = docs.length;
      } catch (err) {
        // Model doesn't exist — skip silently
        data[name] = [];
        counts[name] = 0;
      }
    }

    const payload = {
      version: '1.0',
      app: 'Siflo',
      exportedAt: new Date().toISOString(),
      counts,
      data,
    };

    const json = JSON.stringify(payload, null, 2);
    const filename = `siflo-backup-${new Date().toISOString().split('T')[0]}.json`;
    const sizeBytes = Buffer.byteLength(json, 'utf8');

    // Update log
    log.filename = filename;
    log.sizeBytes = sizeBytes;
    log.counts = counts;
    log.status = 'success';
    await log.save();

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(json);
  } catch (error) {
    log.status = 'failed';
    log.errorMessage = error.message;
    await log.save();

    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// IMPORT ALL — upload JSON, merge into DB
// POST /api/backup/import
// Body: multipart file OR raw JSON
// ─────────────────────────────────────────────
const importAll = async (req, res) => {
  const log = await BackupLog.create({
    type: 'import',
    mode: 'merge',
    status: 'in_progress',
    owner: req.user._id,
    performedBy: req.user ? req.user._id : null,
  });

  try {
    let payload;

    // Accept both file upload and raw JSON body
    if (req.file) {
      const content = fs.readFileSync(req.file.path, 'utf8');
      payload = JSON.parse(content);
      log.filename = req.file.originalname;
      fs.unlinkSync(req.file.path); // cleanup temp file
    } else if (req.body && req.body.data) {
      payload = req.body;
    } else {
      log.status = 'failed';
      log.errorMessage = 'No file uploaded';
      await log.save();
      return res.status(400).json({ message: 'No file uploaded' });
    }

    // Validate format
    if (!payload.data || typeof payload.data !== 'object') {
      log.status = 'failed';
      log.errorMessage = 'Invalid backup format';
      await log.save();
      return res.status(400).json({ message: 'Invalid backup format' });
    }

    const summary = {};
    const totalStats = { inserted: 0, skipped: 0, failed: 0 };

    // Process in order (respects references)
    for (const name of COLLECTIONS) {
      const docs = payload.data[name];
      if (!Array.isArray(docs) || docs.length === 0) {
        summary[name] = { inserted: 0, skipped: 0, failed: 0 };
        continue;
      }

      try {
        const Model = mongoose.model(name);
        const result = await mergeCollection(Model, docs);
        summary[name] = result;
        totalStats.inserted += result.inserted;
        totalStats.skipped += result.skipped;
        totalStats.failed += result.failed;
      } catch (err) {
        summary[name] = { error: err.message };
      }
    }

    log.summary = summary;
    log.counts = totalStats;
    log.status = 'success';
    await log.save();

    return res.json({
      message: 'Import completed',
      summary,
      totalStats,
    });
  } catch (error) {
    log.status = 'failed';
    log.errorMessage = error.message;
    await log.save();

    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// GET BACKUP LOGS
// GET /api/backup/logs
// ─────────────────────────────────────────────
const getBackupLogs = async (req, res) => {
  try {
    const { type, status, page = 1, limit = 20 } = req.query;

    const query = {};
    if (type) query.type = type;
    if (status) query.status = status;

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const [logs, total] = await Promise.all([
      BackupLog.find(query)
        .populate('performedBy', 'username email')
        .sort('-createdAt')
        .skip(skip)
        .limit(limitNum),
      BackupLog.countDocuments(query),
    ]);

    return res.json({
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      count: logs.length,
      logs,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// GET SINGLE LOG
// GET /api/backup/logs/:id
// ─────────────────────────────────────────────
const getBackupLog = async (req, res) => {
  try {
    const log = await BackupLog.findById(req.params.id).populate('performedBy', 'username email');

    if (!log) {
      return res.status(404).json({ message: 'Backup log not found' });
    }

    return res.json({ log });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid log ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// SUMMARY — total counts across all collections
// GET /api/backup/summary
// ─────────────────────────────────────────────
const getDataSummary = async (req, res) => {
  try {
    const counts = {};

    for (const name of COLLECTIONS) {
      try {
        const Model = mongoose.model(name);
        counts[name] = await Model.countDocuments();
      } catch (err) {
        counts[name] = 0;
      }
    }

    return res.json({
      counts,
      total: Object.values(counts).reduce((sum, c) => sum + c, 0),
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  exportAll,
  importAll,
  getBackupLogs,
  getBackupLog,
  getDataSummary,
};
