const CashSession = require('../models/CashSession');
const CashTransaction = require('../models/CashTransaction');
const generateSessionNumber = require('../utils/generateSessionNumber');

const openSession = async (req, res) => {
  try {
    const existingSession = await CashSession.findOne({
      owner: req.user._id,
      status: 'open',
    });
    if (existingSession) {
      return res.status(400).json({ message: 'Session already open' });
    }

    let openingCash = req.body?.openingCash;

    if (openingCash === undefined || openingCash === null || openingCash === '') {
      const lastSession = await CashSession.findOne({
        owner: req.user._id,
        status: 'closed',
      }).sort('-sessionDate');

      if (lastSession) {
        openingCash =
          lastSession.actualCash !== null && lastSession.actualCash !== undefined
            ? lastSession.actualCash
            : lastSession.expectedCash ?? 0;
      } else {
        openingCash = 0;
      }
    }

    openingCash = Number(openingCash);
    if (Number.isNaN(openingCash) || openingCash < 0) {
      return res
        .status(400)
        .json({ message: 'Opening cash must be greater than or equal to zero' });
    }

    const sessionNumber = await generateSessionNumber(req.user._id);

    const session = await CashSession.create({
      owner: req.user._id,
      sessionNumber,
      sessionDate: new Date(),
      openingCash,
      expectedCash: openingCash,
      status: 'open',
      openedBy: req.user?._id || null,
    });

    await CashTransaction.create({
      owner: req.user._id,
      type: 'opening',
      direction: 'in',
      amount: openingCash,
      balanceAfter: openingCash,
      session: session._id,
      description: 'Session opened',
      performedBy: req.user?._id || null,
    });

    return res.status(201).json({
      message: 'Session opened successfully',
      session,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getSessions = async (req, res) => {
  try {
    const { status, from, to, sort, page = 1, limit = 100 } = req.query;

    const query = { owner: req.user._id };
    if (status) query.status = status;

    if (from || to) {
      query.sessionDate = {};
      if (from) query.sessionDate.$gte = new Date(from);
      if (to) query.sessionDate.$lte = new Date(to);
    }

    const sortOption = sort ? sort.split(',').join(' ') : '-sessionDate';

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const [sessions, total] = await Promise.all([
      CashSession.find(query)
        .populate('openedBy', 'username email')
        .populate('closedBy', 'username email')
        .sort(sortOption)
        .skip(skip)
        .limit(limitNum),
      CashSession.countDocuments(query),
    ]);

    return res.status(200).json({
      message: 'Sessions fetched successfully',
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      count: sessions.length,
      sessions,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getSession = async (req, res) => {
  try {
    const { id } = req.params;

    const session = await CashSession.findOne({
      _id: id,
      owner: req.user._id,
    })
      .populate('openedBy', 'username email')
      .populate('closedBy', 'username email');

    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }

    const transactions = await CashTransaction.find({
      owner: req.user._id,
      session: session._id,
    })
      .populate('performedBy', 'username email')
      .sort('transactionDate');

    return res.status(200).json({
      message: 'Session fetched successfully',
      session,
      transactions,
      transactionCount: transactions.length,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid session ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ✅ FIXED — always returns 200, session is null when none is open
const getCurrentSession = async (req, res) => {
  try {
    const session = await CashSession.findOne({
      owner: req.user._id,
      status: 'open',
    }).populate('openedBy', 'username email');

    return res.status(200).json({
      message: session ? 'Current session fetched successfully' : 'No open session',
      session: session || null,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const closeSession = async (req, res) => {
  try {
    const { id } = req.params;

    const session = await CashSession.findOne({
      _id: id,
      owner: req.user._id,
    });
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }

    if (session.status !== 'open') {
      return res.status(400).json({ message: `Session is already ${session.status}` });
    }

    session.status = 'closed';
    session.closedAt = new Date();
    session.closedBy = req.user?._id || null;
    await session.save();

    return res.status(200).json({
      message: 'Session closed successfully',
      session,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid session ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const reconcileSession = async (req, res) => {
  try {
    const { id } = req.params;
    const { actualCash, notes = '' } = req.body;

    if (actualCash === undefined || actualCash === null) {
      return res.status(400).json({ message: 'actualCash is required' });
    }

    const actual = Number(actualCash);
    if (Number.isNaN(actual) || actual < 0) {
      return res.status(400).json({ message: 'actualCash must be >= 0' });
    }

    const session = await CashSession.findOne({
      _id: id,
      owner: req.user._id,
    });
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }

    if (session.status !== 'open') {
      return res.status(400).json({ message: `Session is already ${session.status}` });
    }

    const difference = actual - session.expectedCash;

    session.actualCash = actual;
    session.difference = difference;
    session.status = 'closed';
    session.closedAt = new Date();
    session.closedBy = req.user?._id || null;
    session.notes = notes;
    await session.save();

    await CashTransaction.create({
      owner: req.user._id,
      type: 'closing',
      direction: difference >= 0 ? 'in' : 'out',
      amount: Math.abs(difference) || 0.0001,
      balanceAfter: actual,
      session: session._id,
      description: `Session closed. Difference: ${difference}`,
      performedBy: req.user?._id || null,
    });

    return res.status(200).json({
      message: 'Session reconciled successfully',
      session,
      difference,
      status: difference === 0 ? 'balanced' : difference > 0 ? 'over' : 'short',
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid session ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ✅ FIXED — returns 200 with empty report when no session for the date
const getDailyReport = async (req, res) => {
  try {
    const { date } = req.query;

    let start, end;
    if (date) {
      start = new Date(date);
      start.setHours(0, 0, 0, 0);
      end = new Date(date);
      end.setHours(23, 59, 59, 999);
    } else {
      start = new Date();
      start.setHours(0, 0, 0, 0);
      end = new Date();
      end.setHours(23, 59, 59, 999);
    }

    const session = await CashSession.findOne({
      owner: req.user._id,
      sessionDate: { $gte: start, $lte: end },
    });

    if (!session) {
      return res.status(200).json({
        message: 'No session found for this date',
        date: start,
        session: null,
        totals: {
          cashSales: 0,
          customerPayments: 0,
          supplierPayments: 0,
          expenses: 0,
          refunds: 0,
          adjustmentsIn: 0,
          adjustmentsOut: 0,
        },
        expectedCash: 0,
        actualCash: 0,
        difference: 0,
        status: null,
        transactionCount: 0,
        transactions: [],
      });
    }

    const transactions = await CashTransaction.find({
      owner: req.user._id,
      session: session._id,
    }).sort('transactionDate');

    const totals = {
      cashSales: 0,
      customerPayments: 0,
      supplierPayments: 0,
      expenses: 0,
      refunds: 0,
      adjustmentsIn: 0,
      adjustmentsOut: 0,
    };

    for (const tx of transactions) {
      if (tx.type === 'sale') totals.cashSales += tx.amount;
      else if (tx.type === 'customer_payment') totals.customerPayments += tx.amount;
      else if (tx.type === 'supplier_payment') totals.supplierPayments += tx.amount;
      else if (tx.type === 'expense') totals.expenses += tx.amount;
      else if (tx.type === 'refund') totals.refunds += tx.amount;
      else if (tx.type === 'adjustment_in') totals.adjustmentsIn += tx.amount;
      else if (tx.type === 'adjustment_out') totals.adjustmentsOut += tx.amount;
    }

    return res.status(200).json({
      message: 'Daily report fetched successfully',
      date: start,
      session,
      totals,
      expectedCash: session.expectedCash,
      actualCash: session.actualCash,
      difference: session.difference,
      status: session.status,
      transactionCount: transactions.length,
      transactions,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const deleteSession = async (req, res) => {
  try {
    const { id } = req.params;

    const session = await CashSession.findOne({
      _id: id,
      owner: req.user._id,
    });
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }

    const txCount = await CashTransaction.countDocuments({
      owner: req.user._id,
      session: session._id,
    });
    if (txCount > 0) {
      return res.status(400).json({
        message: `Cannot delete session — it has ${txCount} transactions`,
      });
    }

    await CashSession.findOneAndDelete({
      _id: id,
      owner: req.user._id,
    });

    return res.status(200).json({ message: 'Session deleted successfully' });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid session ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const forceDeleteSession = async (req, res) => {
  try {
    const { id } = req.params;

    const session = await CashSession.findOne({
      _id: id,
      owner: req.user._id,
    });
    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }

    if (session.status === 'open') {
      return res.status(400).json({
        message: 'Cannot delete an open session — close it first',
      });
    }

    const txCount = await CashTransaction.countDocuments({
      owner: req.user._id,
      session: session._id,
    });

    // Cascade delete — remove transactions first, then the session
    await CashTransaction.deleteMany({
      owner: req.user._id,
      session: session._id,
    });

    await CashSession.findOneAndDelete({
      _id: id,
      owner: req.user._id,
    });

    return res.status(200).json({
      message: `Session deleted along with ${txCount} transaction${txCount === 1 ? '' : 's'}`,
      deletedTransactions: txCount,
      sessionNumber: session.sessionNumber,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid session ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  openSession,
  getSessions,
  getSession,
  getCurrentSession,
  closeSession,
  reconcileSession,
  getDailyReport,
  deleteSession,
  forceDeleteSession,
};
