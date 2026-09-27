const fs = require('fs');
const path = require('path');

const mongoose = require('mongoose');

const BackupLog = require('../models/BackupLog');
const { getCollectionNames, mergeCollection } = require('../utils/exportImport');

// ─────────────────────────────────────────────
// EXPORT ALL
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
    const collections = getCollectionNames();

    if (collections.length === 0) {
      log.status = 'failed';
      log.errorMessage = 'No models registered with mongoose';
      await log.save();
      return res.status(500).json({ message: 'No models registered with mongoose' });
    }

    for (const name of collections) {
      try {
        const Model = mongoose.model(name);
        const docs = await Model.find({ owner: req.user._id }).lean();
        data[name] = docs;
        counts[name] = docs.length;
      } catch (err) {
        console.error(`[Backup] export failed for "${name}":`, err.message);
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
// IMPORT ALL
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

    if (req.file) {
      const content = fs.readFileSync(req.file.path, 'utf8');
      payload = JSON.parse(content);
      log.filename = req.file.originalname;
      fs.unlinkSync(req.file.path);
    } else if (req.body && req.body.data) {
      payload = req.body;
    } else {
      log.status = 'failed';
      log.errorMessage = 'No file uploaded';
      await log.save();
      return res.status(400).json({ message: 'No file uploaded' });
    }

    if (!payload.data || typeof payload.data !== 'object') {
      log.status = 'failed';
      log.errorMessage = 'Invalid backup format';
      await log.save();
      return res.status(400).json({ message: 'Invalid backup format' });
    }

    const summary = {};
    const totalStats = { inserted: 0, skipped: 0, failed: 0 };
    const collections = getCollectionNames();

    for (const name of collections) {
      const docs = payload.data[name];
      if (!Array.isArray(docs) || docs.length === 0) {
        summary[name] = { inserted: 0, skipped: 0, failed: 0 };
        continue;
      }

      const scopedDocs = docs.map(doc => ({ ...doc, owner: req.user._id }));

      try {
        const Model = mongoose.model(name);
        const result = await mergeCollection(Model, scopedDocs);
        summary[name] = result;
        totalStats.inserted += result.inserted;
        totalStats.skipped += result.skipped;
        totalStats.failed += result.failed;
      } catch (err) {
        console.error(`[Backup] import failed for "${name}":`, err.message);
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
// ─────────────────────────────────────────────
const getBackupLogs = async (req, res) => {
  try {
    const { type, status, page = 1, limit = 20 } = req.query;

    const query = { owner: req.user._id };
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
// GET SINGLE BACKUP LOG
// ─────────────────────────────────────────────
const getBackupLog = async (req, res) => {
  try {
    const log = await BackupLog.findOne({
      _id: req.params.id,
      owner: req.user._id,
    }).populate('performedBy', 'username email');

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
// DATA SUMMARY
// ─────────────────────────────────────────────
const getDataSummary = async (req, res) => {
  try {
    const counts = {};
    const collections = getCollectionNames();

    if (collections.length === 0) {
      console.warn(
        '[Backup] No models registered with mongoose. ' +
          'Make sure your model files are required before mounting routes.'
      );
    }

    for (const name of collections) {
      try {
        const Model = mongoose.model(name);
        const count = await Model.countDocuments({ owner: req.user._id });
        counts[name] = count;
      } catch (err) {
        console.error(`[Backup] summary failed for "${name}":`, err.message);
        counts[name] = 0;
      }
    }

    const total = Object.values(counts).reduce((sum, c) => sum + c, 0);

    return res.json({ counts, total });
  } catch (error) {
    console.error('[Backup] summary error:', error);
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
