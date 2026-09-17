const Expense = require('../models/Expense');
const Product = require('../models/products');
const Purchase = require('../models/Purchase');
const Sale = require('../models/Sale');

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────
function getRange(period, dateStr) {
  const date = dateStr ? new Date(dateStr) : new Date();

  if (period === 'today') {
    const start = new Date(date);
    start.setHours(0, 0, 0, 0);
    const end = new Date(date);
    end.setHours(23, 59, 59, 999);
    return { start, end };
  }

  if (period === 'week') {
    const start = new Date(date);
    const day = start.getDay();
    start.setDate(start.getDate() - day);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    end.setHours(23, 59, 59, 999);
    return { start, end };
  }

  if (period === 'month') {
    const start = new Date(date.getFullYear(), date.getMonth(), 1);
    const end = new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);
    return { start, end };
  }

  if (period === 'year') {
    const start = new Date(date.getFullYear(), 0, 1);
    const end = new Date(date.getFullYear(), 11, 31, 23, 59, 59, 999);
    return { start, end };
  }

  return { start: null, end: null };
}

function buildDateMatch(from, to, field = 'createdAt') {
  const match = {};
  if (from || to) {
    match[field] = {};
    if (from) match[field].$gte = new Date(from);
    if (to) match[field].$lte = new Date(to);
  }
  return match;
}

// Core P&L calculation — reused everywhere
async function computePL({ from, to }) {
  const saleMatch = { status: 'completed', ...buildDateMatch(from, to, 'createdAt') };
  const purchaseMatch = { status: 'completed', ...buildDateMatch(from, to, 'createdAt') };
  const expenseMatch = { status: 'active', ...buildDateMatch(from, to, 'expenseDate') };

  const [salesAgg, purchaseAgg, expenseAgg] = await Promise.all([
    Sale.aggregate([
      { $match: saleMatch },
      {
        $group: {
          _id: null,
          revenue: { $sum: '$grandTotal' },
          totalCost: { $sum: '$totalCost' },
          totalProfit: { $sum: '$totalProfit' },
          totalDiscount: { $sum: '$discount' },
          totalTax: { $sum: '$tax' },
          salesCount: { $sum: 1 },
        },
      },
    ]),
    Purchase.aggregate([
      { $match: purchaseMatch },
      {
        $group: {
          _id: null,
          purchases: { $sum: '$grandTotal' },
          purchaseCount: { $sum: 1 },
        },
      },
    ]),
    Expense.aggregate([
      { $match: expenseMatch },
      {
        $group: {
          _id: null,
          expenses: { $sum: '$amount' },
          expenseCount: { $sum: 1 },
        },
      },
    ]),
  ]);

  const revenue = salesAgg[0]?.revenue || 0;
  const totalCost = salesAgg[0]?.totalCost || 0;
  const totalProfit = salesAgg[0]?.totalProfit || 0;
  const purchases = purchaseAgg[0]?.purchases || 0;
  const expenses = expenseAgg[0]?.expenses || 0;

  const grossProfit = revenue - totalCost;
  const netProfit = grossProfit - expenses;

  return {
    revenue,
    cogs: totalCost,
    grossProfit,
    grossMargin: revenue > 0 ? Number(((grossProfit / revenue) * 100).toFixed(2)) : 0,
    expenses,
    netProfit,
    netMargin: revenue > 0 ? Number(((netProfit / revenue) * 100).toFixed(2)) : 0,
    purchases,
    discount: salesAgg[0]?.totalDiscount || 0,
    tax: salesAgg[0]?.totalTax || 0,
    salesCount: salesAgg[0]?.salesCount || 0,
    purchaseCount: purchaseAgg[0]?.purchaseCount || 0,
    expenseCount: expenseAgg[0]?.expenseCount || 0,
  };
}

// ─────────────────────────────────────────────
// 1. DAILY PROFIT
// GET /api/profit/daily?from=&to=
// ─────────────────────────────────────────────
const getDailyProfit = async (req, res) => {
  try {
    const { from, to } = req.query;
    let start, end;

    if (from && to) {
      start = new Date(from);
      start.setHours(0, 0, 0, 0);
      end = new Date(to);
      end.setHours(23, 59, 59, 999);
    } else {
      end = new Date();
      end.setHours(23, 59, 59, 999);
      start = new Date();
      start.setDate(start.getDate() - 6);
      start.setHours(0, 0, 0, 0);
    }

    const data = await Sale.aggregate([
      { $match: { createdAt: { $gte: start, $lte: end }, status: 'completed' } },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' },
            day: { $dayOfMonth: '$createdAt' },
          },
          revenue: { $sum: '$grandTotal' },
          cogs: { $sum: '$totalCost' },
          grossProfit: { $sum: '$totalProfit' },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } },
      {
        $project: {
          _id: 0,
          date: {
            $dateFromParts: {
              year: '$_id.year',
              month: '$_id.month',
              day: '$_id.day',
            },
          },
          revenue: 1,
          cogs: 1,
          grossProfit: 1,
          count: 1,
        },
      },
    ]);

    // Add expenses per day
    const expenseData = await Expense.aggregate([
      {
        $match: {
          expenseDate: { $gte: start, $lte: end },
          status: 'active',
        },
      },
      {
        $group: {
          _id: {
            year: { $year: '$expenseDate' },
            month: { $month: '$expenseDate' },
            day: { $dayOfMonth: '$expenseDate' },
          },
          expenses: { $sum: '$amount' },
        },
      },
    ]);

    const expenseMap = {};
    for (const e of expenseData) {
      const key = `${e._id.year}-${e._id.month}-${e._id.day}`;
      expenseMap[key] = e.expenses;
    }

    for (const row of data) {
      const key = `${row.date.getFullYear()}-${row.date.getMonth() + 1}-${row.date.getDate()}`;
      row.expenses = expenseMap[key] || 0;
      row.netProfit = row.grossProfit - row.expenses;
    }

    return res.json({ from: start, to: end, days: data.length, data });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// 2. MONTHLY PROFIT
// GET /api/profit/monthly?year=2026
// ─────────────────────────────────────────────
const getMonthlyProfit = async (req, res) => {
  try {
    const year = Number(req.query.year) || new Date().getFullYear();
    const start = new Date(year, 0, 1);
    const end = new Date(year, 11, 31, 23, 59, 59, 999);

    const sales = await Sale.aggregate([
      { $match: { createdAt: { $gte: start, $lte: end }, status: 'completed' } },
      {
        $group: {
          _id: { month: { $month: '$createdAt' } },
          revenue: { $sum: '$grandTotal' },
          cogs: { $sum: '$totalCost' },
          grossProfit: { $sum: '$totalProfit' },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.month': 1 } },
    ]);

    const expenses = await Expense.aggregate([
      {
        $match: {
          expenseDate: { $gte: start, $lte: end },
          status: 'active',
        },
      },
      {
        $group: {
          _id: { month: { $month: '$expenseDate' } },
          expenses: { $sum: '$amount' },
        },
      },
    ]);

    const expenseMap = {};
    for (const e of expenses) expenseMap[e._id.month] = e.expenses;

    const months = Array.from({ length: 12 }, (_, i) => ({
      month: i + 1,
      revenue: 0,
      cogs: 0,
      grossProfit: 0,
      expenses: 0,
      netProfit: 0,
      count: 0,
    }));

    for (const row of sales) {
      const idx = row._id.month - 1;
      months[idx].revenue = row.revenue;
      months[idx].cogs = row.cogs;
      months[idx].grossProfit = row.grossProfit;
      months[idx].count = row.count;
    }

    for (let i = 0; i < 12; i++) {
      months[i].expenses = expenseMap[i + 1] || 0;
      months[i].netProfit = months[i].grossProfit - months[i].expenses;
    }

    return res.json({ year, months });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// 3. YEARLY PROFIT
// GET /api/profit/yearly
// ─────────────────────────────────────────────
const getYearlyProfit = async (req, res) => {
  try {
    const sales = await Sale.aggregate([
      { $match: { status: 'completed' } },
      {
        $group: {
          _id: { year: { $year: '$createdAt' } },
          revenue: { $sum: '$grandTotal' },
          cogs: { $sum: '$totalCost' },
          grossProfit: { $sum: '$totalProfit' },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1 } },
    ]);

    const expenses = await Expense.aggregate([
      { $match: { status: 'active' } },
      {
        $group: {
          _id: { year: { $year: '$expenseDate' } },
          expenses: { $sum: '$amount' },
        },
      },
    ]);

    const expenseMap = {};
    for (const e of expenses) expenseMap[e._id.year] = e.expenses;

    const data = sales.map(row => ({
      year: row._id.year,
      revenue: row.revenue,
      cogs: row.cogs,
      grossProfit: row.grossProfit,
      expenses: expenseMap[row._id.year] || 0,
      netProfit: row.grossProfit - (expenseMap[row._id.year] || 0),
      count: row.count,
    }));

    return res.json({ years: data.length, data });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// 4. PRODUCT-WISE PROFIT
// GET /api/profit/product-wise?from=&to=&limit=20
// ─────────────────────────────────────────────
const getProductWiseProfit = async (req, res) => {
  try {
    const { from, to, limit = 20 } = req.query;

    const match = { status: 'completed' };
    if (from || to) {
      match.createdAt = {};
      if (from) match.createdAt.$gte = new Date(from);
      if (to) match.createdAt.$lte = new Date(to);
    }

    const data = await Sale.aggregate([
      { $match: match },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.product',
          name: { $first: '$items.name' },
          sku: { $first: '$items.sku' },
          quantitySold: { $sum: '$items.quantity' },
          revenue: { $sum: '$items.subtotal' },
          cost: {
            $sum: { $multiply: ['$items.costPrice', '$items.quantity'] },
          },
          profit: { $sum: '$items.profit' },
        },
      },
      {
        $addFields: {
          margin: {
            $cond: [
              { $gt: ['$revenue', 0] },
              { $multiply: [{ $divide: ['$profit', '$revenue'] }, 100] },
              0,
            ],
          },
        },
      },
      { $sort: { profit: -1 } },
      { $limit: Number(limit) },
    ]);

    return res.json({ count: data.length, data });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// 5. SALES VS PROFIT (side-by-side per period)
// GET /api/profit/sales-vs-profit?period=month&year=2026
// ─────────────────────────────────────────────
const getSalesVsProfit = async (req, res) => {
  try {
    const period = req.query.period || 'month';
    const year = Number(req.query.year) || new Date().getFullYear();

    let groupField;
    let sortField;

    if (period === 'month') {
      groupField = { month: { $month: '$createdAt' } };
      sortField = { '_id.month': 1 };
    } else if (period === 'year') {
      groupField = { year: { $year: '$createdAt' } };
      sortField = { '_id.year': 1 };
    } else {
      // day
      groupField = {
        year: { $year: '$createdAt' },
        month: { $month: '$createdAt' },
        day: { $dayOfMonth: '$createdAt' },
      };
      sortField = { '_id.year': 1, '_id.month': 1, '_id.day': 1 };
    }

    const match = { status: 'completed' };
    if (period === 'month' || period === 'day') {
      match.createdAt = {
        $gte: new Date(year, 0, 1),
        $lte: new Date(year, 11, 31, 23, 59, 59, 999),
      };
    }

    const data = await Sale.aggregate([
      { $match: match },
      {
        $group: {
          _id: groupField,
          revenue: { $sum: '$grandTotal' },
          profit: { $sum: '$totalProfit' },
          count: { $sum: 1 },
        },
      },
      { $sort: sortField },
    ]);

    return res.json({ period, year, points: data.length, data });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// 6. EXPENSES VS PROFIT
// GET /api/profit/expenses-vs-profit?period=month&year=2026
// ─────────────────────────────────────────────
const getExpensesVsProfit = async (req, res) => {
  try {
    const period = req.query.period || 'month';
    const year = Number(req.query.year) || new Date().getFullYear();

    const start = new Date(year, 0, 1);
    const end = new Date(year, 11, 31, 23, 59, 59, 999);

    const sales = await Sale.aggregate([
      { $match: { createdAt: { $gte: start, $lte: end }, status: 'completed' } },
      {
        $group: {
          _id: { month: { $month: '$createdAt' } },
          grossProfit: { $sum: '$totalProfit' },
        },
      },
    ]);

    const expenses = await Expense.aggregate([
      {
        $match: {
          expenseDate: { $gte: start, $lte: end },
          status: 'active',
        },
      },
      {
        $group: {
          _id: { month: { $month: '$expenseDate' } },
          expenses: { $sum: '$amount' },
        },
      },
    ]);

    const grossMap = {};
    for (const s of sales) grossMap[s._id.month] = s.grossProfit;

    const expMap = {};
    for (const e of expenses) expMap[e._id.month] = e.expenses;

    const months = Array.from({ length: 12 }, (_, i) => {
      const gross = grossMap[i + 1] || 0;
      const exp = expMap[i + 1] || 0;
      return {
        month: i + 1,
        grossProfit: gross,
        expenses: exp,
        netProfit: gross - exp,
      };
    });

    return res.json({ year, months });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// 7. OVERALL P&L SUMMARY (any date range)
// GET /api/profit/summary?from=&to=
// ─────────────────────────────────────────────
const getProfitSummary = async (req, res) => {
  try {
    const { from, to } = req.query;
    const summary = await computePL({ from, to });

    return res.json({
      from: from || null,
      to: to || null,
      ...summary,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getDailyProfit,
  getMonthlyProfit,
  getYearlyProfit,
  getProductWiseProfit,
  getSalesVsProfit,
  getExpensesVsProfit,
  getProfitSummary,
};
