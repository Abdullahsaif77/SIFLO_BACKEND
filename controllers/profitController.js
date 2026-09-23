const Expense = require('../models/Expense');
const Product = require('../models/products');
const Purchase = require('../models/Purchase');
const Sale = require('../models/Sale');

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

async function computePL({ from, to, owner }) {
  const saleMatch = { owner, status: 'completed', ...buildDateMatch(from, to, 'createdAt') };
  const purchaseMatch = { owner, status: 'completed', ...buildDateMatch(from, to, 'createdAt') };
  const expenseMatch = { owner, status: 'active', ...buildDateMatch(from, to, 'expenseDate') };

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

// ✅ FIXED: walks every day in the range so days with expenses
//           but no sales still show up in the chart.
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

    // Fetch sales and expenses in parallel
    const [salesAgg, expenseAgg] = await Promise.all([
      Sale.aggregate([
        {
          $match: {
            owner: req.user._id,
            createdAt: { $gte: start, $lte: end },
            status: 'completed',
          },
        },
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
      ]),
      Expense.aggregate([
        {
          $match: {
            owner: req.user._id,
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
      ]),
    ]);

    // Build lookup maps keyed by Y-M-D
    const salesMap = {};
    for (const r of salesAgg) {
      const key = `${r._id.year}-${r._id.month}-${r._id.day}`;
      salesMap[key] = r;
    }

    const expenseMap = {};
    for (const e of expenseAgg) {
      const key = `${e._id.year}-${e._id.month}-${e._id.day}`;
      expenseMap[key] = e.expenses;
    }

    // ✅ Walk every day in [start, end] so no day is missing
    const data = [];
    const cursor = new Date(start);
    cursor.setHours(0, 0, 0, 0);

    const endDay = new Date(end);
    endDay.setHours(0, 0, 0, 0);

    while (cursor <= endDay) {
      const y = cursor.getFullYear();
      const m = cursor.getMonth() + 1;
      const d = cursor.getDate();
      const key = `${y}-${m}-${d}`;

      const s = salesMap[key];
      const revenue = s?.revenue || 0;
      const cogs = s?.cogs || 0;
      const grossProfit = s?.grossProfit || 0;
      const count = s?.count || 0;
      const expenses = expenseMap[key] || 0;
      const netProfit = grossProfit - expenses;

      data.push({
        date: new Date(y, m - 1, d),
        revenue,
        cogs,
        grossProfit,
        expenses,
        netProfit,
        count,
      });

      cursor.setDate(cursor.getDate() + 1);
    }

    return res.json({ from: start, to: end, days: data.length, data });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getMonthlyProfit = async (req, res) => {
  try {
    const year = Number(req.query.year) || new Date().getFullYear();
    const start = new Date(year, 0, 1);
    const end = new Date(year, 11, 31, 23, 59, 59, 999);

    const sales = await Sale.aggregate([
      {
        $match: { owner: req.user._id, createdAt: { $gte: start, $lte: end }, status: 'completed' },
      },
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
          owner: req.user._id,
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

const getYearlyProfit = async (req, res) => {
  try {
    const sales = await Sale.aggregate([
      { $match: { owner: req.user._id, status: 'completed' } },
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
      { $match: { owner: req.user._id, status: 'active' } },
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

const getProductWiseProfit = async (req, res) => {
  try {
    const { from, to, limit = 20 } = req.query;

    const match = { owner: req.user._id, status: 'completed' };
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
      groupField = {
        year: { $year: '$createdAt' },
        month: { $month: '$createdAt' },
        day: { $dayOfMonth: '$createdAt' },
      };
      sortField = { '_id.year': 1, '_id.month': 1, '_id.day': 1 };
    }

    const match = { owner: req.user._id, status: 'completed' };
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

const getExpensesVsProfit = async (req, res) => {
  try {
    const period = req.query.period || 'month';
    const year = Number(req.query.year) || new Date().getFullYear();

    const start = new Date(year, 0, 1);
    const end = new Date(year, 11, 31, 23, 59, 59, 999);

    const sales = await Sale.aggregate([
      {
        $match: { owner: req.user._id, createdAt: { $gte: start, $lte: end }, status: 'completed' },
      },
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
          owner: req.user._id,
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

const getProfitSummary = async (req, res) => {
  try {
    const { from, to } = req.query;
    const summary = await computePL({ from, to, owner: req.user._id });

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
