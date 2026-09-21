const CashSession = require('../models/CashSession');
const CashTransaction = require('../models/CashTransaction');

const createAdjustment = async (req, res) => {
  try {
    const { direction, amount, reason = '', reference = '' } = req.body;

    if (direction !== 'in' && direction !== 'out') {
      return res.status(400).json({ message: "Direction must be 'in' or 'out'" });
    }

    const amt = Number(amount);
    if (Number.isNaN(amt) || amt <= 0) {
      return res.status(400).json({ message: 'Amount must be greater than 0' });
    }

    const session = await CashSession.findOne({
      owner: req.user._id,
      status: 'open',
    });
    if (!session) {
      return res.status(400).json({ message: 'No open session found' });
    }

    if (direction === 'out' && amt > session.expectedCash) {
      return res.status(400).json({ message: 'Insufficient cash in session' });
    }

    const newBalance = direction === 'in' ? session.expectedCash + amt : session.expectedCash - amt;

    const transaction = await CashTransaction.create({
      owner: req.user._id,
      type: direction === 'in' ? 'adjustment_in' : 'adjustment_out',
      direction,
      amount: amt,
      balanceAfter: newBalance,
      session: session._id,
      reference,
      description: reason,
      performedBy: req.user ? req.user._id : null,
    });

    session.expectedCash = newBalance;
    if (direction === 'in') {
      session.totalAdjustmentsIn += amt;
    } else {
      session.totalAdjustmentsOut += amt;
    }
    await session.save();

    return res.status(201).json({
      message: 'Adjustment recorded successfully',
      transaction,
      session,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getTransactions = async (req, res) => {
  try {
    const { type, direction, session, from, to, sort, page = 1, limit = 20 } = req.query;

    const query = { owner: req.user._id };

    if (type) query.type = type;
    if (direction) query.direction = direction;
    if (session) query.session = session;

    if (from || to) {
      query.transactionDate = {};
      if (from) query.transactionDate.$gte = new Date(from);
      if (to) query.transactionDate.$lte = new Date(to);
    }

    const sortBy = sort ? sort.split(',').join(' ') : '-transactionDate';

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const [transactions, total] = await Promise.all([
      CashTransaction.find(query)
        .populate('session', 'sessionNumber sessionDate status')
        .populate('performedBy', 'username email')
        .sort(sortBy)
        .skip(skip)
        .limit(limitNum),
      CashTransaction.countDocuments(query),
    ]);

    return res.status(200).json({
      message: 'Transactions fetched successfully',
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      count: transactions.length,
      transactions,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getTransaction = async (req, res) => {
  try {
    const transaction = await CashTransaction.findOne({
      _id: req.params.id,
      owner: req.user._id,
    })
      .populate('session', 'sessionNumber sessionDate status expectedCash')
      .populate('performedBy', 'username email');

    if (!transaction) {
      return res.status(404).json({ message: 'Transaction not found' });
    }

    return res.status(200).json({
      message: 'Transaction fetched successfully',
      transaction,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid transaction ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const getTransactionsBySession = async (req, res) => {
  try {
    const { sessionId } = req.params;

    const session = await CashSession.findOne({
      _id: sessionId,
      owner: req.user._id,
    });
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }

    const transactions = await CashTransaction.find({
      owner: req.user._id,
      session: sessionId,
    })
      .populate('performedBy', 'username email')
      .sort('transactionDate');

    return res.status(200).json({
      message: 'Session transactions fetched successfully',
      session,
      count: transactions.length,
      transactions,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid session ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const getCashBalance = async (req, res) => {
  try {
    const latest = await CashTransaction.findOne({ owner: req.user._id })
      .sort('-transactionDate')
      .populate('session', 'sessionNumber status');

    const openSession = await CashSession.findOne({
      owner: req.user._id,
      status: 'open',
    }).populate('openedBy', 'username');

    return res.status(200).json({
      message: 'Cash balance fetched successfully',
      currentBalance: latest ? latest.balanceAfter : 0,
      lastTransactionAt: latest ? latest.transactionDate : null,
      lastTransaction: latest || null,
      openSession: openSession || null,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getCashSummary = async (req, res) => {
  try {
    const { from, to, session } = req.query;

    const match = { owner: req.user._id };
    if (session) match.session = require('mongoose').Types.ObjectId(session);

    if (from || to) {
      match.transactionDate = {};
      if (from) match.transactionDate.$gte = new Date(from);
      if (to) match.transactionDate.$lte = new Date(to);
    }

    const byType = await CashTransaction.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$type',
          totalIn: {
            $sum: { $cond: [{ $eq: ['$direction', 'in'] }, '$amount', 0] },
          },
          totalOut: {
            $sum: { $cond: [{ $eq: ['$direction', 'out'] }, '$amount', 0] },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    let totalIn = 0;
    let totalOut = 0;
    let count = 0;

    for (const row of byType) {
      totalIn += row.totalIn;
      totalOut += row.totalOut;
      count += row.count;
    }

    return res.status(200).json({
      message: 'Cash summary fetched successfully',
      from: from || null,
      to: to || null,
      totalIn,
      totalOut,
      net: totalIn - totalOut,
      count,
      byType,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const searchTransactions = async (req, res) => {
  try {
    const { q } = req.query;

    if (!q) {
      return res.status(400).json({ message: "Search query 'q' is required" });
    }

    const transactions = await CashTransaction.find({
      owner: req.user._id,
      $or: [
        { reference: { $regex: q, $options: 'i' } },
        { description: { $regex: q, $options: 'i' } },
      ],
    })
      .populate('session', 'sessionNumber sessionDate')
      .populate('performedBy', 'username')
      .sort('-transactionDate')
      .limit(20);

    return res.status(200).json({
      message: 'Search results fetched',
      count: transactions.length,
      transactions,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createAdjustment,
  getTransactions,
  getTransaction,
  getTransactionsBySession,
  getCashBalance,
  getCashSummary,
  searchTransactions,
};
