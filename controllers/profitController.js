const Expense = require('../models/Expense');
const Product = require('../models/products');
const Purchase = require('../models/Purchase');
const Sale = require('../models/Sale');
const SaleReturn = require('../models/SaleReturn'); // ✅ ADD

// ================================================================
// ✅ FIX: parse "YYYY-MM-DD" as LOCAL start/end of day
// ================================================================
function parseLocalStart(value) {
  if (!value) return null;
  const str = String(value).trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (m) {
    const [, y, mo, d] = m;
    return new Date(Number(y), Number(mo) - 1, Number(d), 0, 0, 0, 0);
  }
  return new Date(str);
}

function parseLocalEnd(value) {
  if (!value) return null;
  const str = String(value).trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (m) {
    const [, y, mo, d] = m;
    return new Date(Number(y), Number(mo) - 1, Number(d), 23, 59, 59, 999);
  }
  return new Date(str);
}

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

// ✅ FIX: use local-day parsers instead of `new Date(str)` (which is UTC)
function buildDateMatch(from, to, field = 'createdAt') {
  const match = {};
  if (from || to) {
    match[field] = {};
    if (from) match[field].$gte = parseLocalStart(from);
    if (to) match[field].$lte = parseLocalEnd(to);
  }
  return match;
}

// ================================================================
// ✅ FIX: computePL — subtracts SaleReturn from revenue and COGS
// ================================================================
async function computePL({ from, to, owner }) {
  const saleMatch = { owner, status: 'completed', ...buildDateMatch(from, to, 'createdAt') };
  const returnMatch = { owner, status: 'completed', ...buildDateMatch(from, to, 'createdAt') };
  const purchaseMatch = { owner, status: 'completed', ...buildDateMatch(from, to, 'createdAt') };
  const expenseMatch = { owner, status: 'active', ...buildDateMatch(from, to, 'expenseDate') };

  const [salesAgg, returnsAgg, purchaseAgg, expenseAgg] = await Promise.all([
    Sale.aggregate([
      { $match: saleMatch },
      {
        $group: {
          _id: null,
          grossRevenue: { $sum: '$grandTotal' },
          grossCost: { $sum: '$totalCost' },
          totalProfit: { $sum: '$totalProfit' },
          totalDiscount: { $sum: '$discount' },
          totalTax: { $sum: '$tax' },
          salesCount: { $sum: 1 },
        },
      },
    ]),
    SaleReturn.aggregate([
      { $match: returnMatch },
      { $unwind: '$items' },
      {
        $group: {
          _id: null,
          returnedRevenue: { $sum: '$items.subtotal' },
          returnedCost: { $sum: { $multiply: ['$items.costPrice', '$items.quantity'] } },
          returnCount: { $sum: 1 },
        },
      },
    ]),
    Purchase.aggregate([
      { $match: purchaseMatch },
      { $group: { _id: null, purchases: { $sum: '$grandTotal' }, purchaseCount: { $sum: 1 } } },
    ]),
    Expense.aggregate([
      { $match: expenseMatch },
      { $group: { _id: null, expenses: { $sum: '$amount' }, expenseCount: { $sum: 1 } } },
    ]),
  ]);

  const s = salesAgg[0] || {};
  const r = returnsAgg[0] || {};

  const grossRevenue = s.grossRevenue || 0;
  const returnedRevenue = r.returnedRevenue || 0;
  const revenue = grossRevenue - returnedRevenue;

  const grossCost = s.grossCost || 0;
  const returnedCost = r.returnedCost || 0;
  const cogs = grossCost - returnedCost;

  const purchases = purchaseAgg[0]?.purchases || 0;
  const expenses = expenseAgg[0]?.expenses || 0;

  const grossProfit = revenue - cogs;
  const netProfit = grossProfit - expenses;

  return {
    revenue,
    cogs,
    grossProfit,
    grossMargin: revenue > 0 ? Number(((grossProfit / revenue) * 100).toFixed(2)) : 0,
    expenses,
    netProfit,
    netMargin: revenue > 0 ? Number(((netProfit / revenue) * 100).toFixed(2)) : 0,
    purchases,
    discount: s.totalDiscount || 0,
    tax: s.totalTax || 0,
    salesCount: s.salesCount || 0,
    returnCount: r.returnCount || 0,
    purchaseCount: purchaseAgg[0]?.purchaseCount || 0,
    expenseCount: expenseAgg[0]?.expenseCount || 0,
  };
}

// ================================================================
// DAILY
// ================================================================
const getDailyProfit = async (req, res) => {
  try {
    const { from, to } = req.query;
    let start, end;

    if (from && to) {
      start = parseLocalStart(from); // ✅ FIX
      end = parseLocalEnd(to); // ✅ FIX
    } else {
      end = new Date();
      end.setHours(23, 59, 59, 999);
      start = new Date();
      start.setDate(start.getDate() - 6);
      start.setHours(0, 0, 0, 0);
    }

    const [salesAgg, returnsAgg, expenseAgg] = await Promise.all([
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
      SaleReturn.aggregate([
        {
          $match: {
            owner: req.user._id,
            createdAt: { $gte: start, $lte: end },
            status: 'completed',
          },
        },
        { $unwind: '$items' },
        {
          $group: {
            _id: {
              year: { $year: '$createdAt' },
              month: { $month: '$createdAt' },
              day: { $dayOfMonth: '$createdAt' },
            },
            returnedRevenue: { $sum: '$items.subtotal' },
            returnedCost: { $sum: { $multiply: ['$items.costPrice', '$items.quantity'] } },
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

    const salesMap = {};
    for (const r of salesAgg) salesMap[`${r._id.year}-${r._id.month}-${r._id.day}`] = r;
    const returnMap = {};
    for (const r of returnsAgg) returnMap[`${r._id.year}-${r._id.month}-${r._id.day}`] = r;
    const expenseMap = {};
    for (const e of expenseAgg)
      expenseMap[`${e._id.year}-${e._id.month}-${e._id.day}`] = e.expenses;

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
      const r = returnMap[key];

      const grossRevenue = s?.revenue || 0;
      const returnedRevenue = r?.returnedRevenue || 0;
      const revenue = grossRevenue - returnedRevenue;

      const grossCogs = s?.cogs || 0;
      const returnedCost = r?.returnedCost || 0;
      const cogs = grossCogs - returnedCost;

      const grossProfit = revenue - cogs;
      const expenses = expenseMap[key] || 0;
      const netProfit = grossProfit - expenses;

      data.push({
        date: new Date(y, m - 1, d),
        revenue,
        cogs,
        grossProfit,
        expenses,
        netProfit,
        count: s?.count || 0,
      });

      cursor.setDate(cursor.getDate() + 1);
    }

    return res.json({ from: start, to: end, days: data.length, data });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ================================================================
// MONTHLY
// ================================================================
const getMonthlyProfit = async (req, res) => {
  try {
    const year = Number(req.query.year) || new Date().getFullYear();
    const start = new Date(year, 0, 1);
    const end = new Date(year, 11, 31, 23, 59, 59, 999);

    const [sales, returns, expenses] = await Promise.all([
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
            _id: { month: { $month: '$createdAt' } },
            revenue: { $sum: '$grandTotal' },
            cogs: { $sum: '$totalCost' },
            count: { $sum: 1 },
          },
        },
      ]),
      SaleReturn.aggregate([
        {
          $match: {
            owner: req.user._id,
            createdAt: { $gte: start, $lte: end },
            status: 'completed',
          },
        },
        { $unwind: '$items' },
        {
          $group: {
            _id: { month: { $month: '$createdAt' } },
            returnedRevenue: { $sum: '$items.subtotal' },
            returnedCost: { $sum: { $multiply: ['$items.costPrice', '$items.quantity'] } },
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
        { $group: { _id: { month: { $month: '$expenseDate' } }, expenses: { $sum: '$amount' } } },
      ]),
    ]);

    const salesMap = {};
    for (const r of sales) salesMap[r._id.month] = r;
    const returnMap = {};
    for (const r of returns) returnMap[r._id.month] = r;
    const expenseMap = {};
    for (const e of expenses) expenseMap[e._id.month] = e.expenses;

    const months = Array.from({ length: 12 }, (_, i) => {
      const m = i + 1;
      const s = salesMap[m] || {};
      const r = returnMap[m] || {};

      const grossRevenue = s.revenue || 0;
      const returnedRevenue = r.returnedRevenue || 0;
      const revenue = grossRevenue - returnedRevenue;

      const grossCogs = s.cogs || 0;
      const returnedCost = r.returnedCost || 0;
      const cogs = grossCogs - returnedCost;

      const grossProfit = revenue - cogs;
      const exp = expenseMap[m] || 0;

      return {
        month: m,
        revenue,
        cogs,
        grossProfit,
        expenses: exp,
        netProfit: grossProfit - exp,
        count: s.count || 0,
      };
    });

    return res.json({ year, months });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ================================================================
// YEARLY
// ================================================================
const getYearlyProfit = async (req, res) => {
  try {
    const [sales, returns, expenses] = await Promise.all([
      Sale.aggregate([
        { $match: { owner: req.user._id, status: 'completed' } },
        {
          $group: {
            _id: { year: { $year: '$createdAt' } },
            revenue: { $sum: '$grandTotal' },
            cogs: { $sum: '$totalCost' },
            count: { $sum: 1 },
          },
        },
      ]),
      SaleReturn.aggregate([
        { $match: { owner: req.user._id, status: 'completed' } },
        { $unwind: '$items' },
        {
          $group: {
            _id: { year: { $year: '$createdAt' } },
            returnedRevenue: { $sum: '$items.subtotal' },
            returnedCost: { $sum: { $multiply: ['$items.costPrice', '$items.quantity'] } },
          },
        },
      ]),
      Expense.aggregate([
        { $match: { owner: req.user._id, status: 'active' } },
        { $group: { _id: { year: { $year: '$expenseDate' } }, expenses: { $sum: '$amount' } } },
      ]),
    ]);

    const returnMap = {};
    for (const r of returns) returnMap[r._id.year] = r;
    const expenseMap = {};
    for (const e of expenses) expenseMap[e._id.year] = e.expenses;

    const data = sales.map(s => {
      const y = s._id.year;
      const r = returnMap[y] || {};

      const grossRevenue = s.revenue;
      const returnedRevenue = r.returnedRevenue || 0;
      const revenue = grossRevenue - returnedRevenue;

      const grossCogs = s.cogs;
      const returnedCost = r.returnedCost || 0;
      const cogs = grossCogs - returnedCost;

      const grossProfit = revenue - cogs;
      const exp = expenseMap[y] || 0;

      return {
        year: y,
        revenue,
        cogs,
        grossProfit,
        expenses: exp,
        netProfit: grossProfit - exp,
        count: s.count,
      };
    });

    return res.json({ years: data.length, data });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ================================================================
// PRODUCT-WISE
// ================================================================
const getProductWiseProfit = async (req, res) => {
  try {
    const { from, to, limit = 20 } = req.query;

    const match = { owner: req.user._id, status: 'completed' };
    if (from || to) {
      match.createdAt = {};
      if (from) match.createdAt.$gte = parseLocalStart(from); // ✅ FIX
      if (to) match.createdAt.$lte = parseLocalEnd(to); // ✅ FIX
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
          cost: { $sum: { $multiply: ['$items.costPrice', '$items.quantity'] } },
          profit: { $sum: '$items.profit' },
        },
      },
      {
        $lookup: {
          from: 'salereturns',
          let: { pid: '$_id' },
          pipeline: [
            { $match: { owner: req.user._id, status: 'completed' } },
            { $unwind: '$items' },
            { $match: { $expr: { $eq: ['$items.product', '$$pid'] } } },
            {
              $group: {
                _id: null,
                returnedQty: { $sum: '$items.quantity' },
                returnedRevenue: { $sum: '$items.subtotal' },
                returnedCost: { $sum: { $multiply: ['$items.costPrice', '$items.quantity'] } },
              },
            },
          ],
          as: 'returns',
        },
      },
      {
        $addFields: {
          returnedQty: { $ifNull: [{ $arrayElemAt: ['$returns.returnedQty', 0] }, 0] },
          returnedRevenue: { $ifNull: [{ $arrayElemAt: ['$returns.returnedRevenue', 0] }, 0] },
          returnedCost: { $ifNull: [{ $arrayElemAt: ['$returns.returnedCost', 0] }, 0] },
        },
      },
      {
        $addFields: {
          netQty: { $subtract: ['$quantitySold', '$returnedQty'] },
          revenue: { $subtract: ['$revenue', '$returnedRevenue'] },
          netCost: { $subtract: ['$cost', '$returnedCost'] },
        },
      },
      { $addFields: { profit: { $subtract: ['$revenue', '$netCost'] } } },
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

// ================================================================
// SALES VS PROFIT
// ================================================================
const getSalesVsProfit = async (req, res) => {
  try {
    const period = req.query.period || 'month';
    const year = Number(req.query.year) || new Date().getFullYear();

    let groupField, sortField;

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

    const [sales, returns] = await Promise.all([
      Sale.aggregate([
        { $match: match },
        {
          $group: {
            _id: groupField,
            revenue: { $sum: '$grandTotal' },
            cogs: { $sum: '$totalCost' },
            count: { $sum: 1 },
          },
        },
        { $sort: sortField },
      ]),
      SaleReturn.aggregate([
        { $match: match },
        { $unwind: '$items' },
        {
          $group: {
            _id: groupField,
            returnedRevenue: { $sum: '$items.subtotal' },
            returnedCost: { $sum: { $multiply: ['$items.costPrice', '$items.quantity'] } },
          },
        },
      ]),
    ]);

    const key = id =>
      period === 'year'
        ? `${id.year}`
        : period === 'month'
        ? `${id.month}`
        : `${id.year}-${id.month}-${id.day}`;

    const retMap = {};
    for (const r of returns) retMap[key(r._id)] = r;

    const data = sales.map(s => {
      const r = retMap[key(s._id)] || {};
      const revenue = (s.revenue || 0) - (r.returnedRevenue || 0);
      const cogs = (s.cogs || 0) - (r.returnedCost || 0);
      const profit = revenue - cogs;
      return { _id: s._id, revenue, profit, count: s.count };
    });

    return res.json({ period, year, points: data.length, data });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ================================================================
// EXPENSES VS PROFIT
// ================================================================
const getExpensesVsProfit = async (req, res) => {
  try {
    const year = Number(req.query.year) || new Date().getFullYear();
    const start = new Date(year, 0, 1);
    const end = new Date(year, 11, 31, 23, 59, 59, 999);

    const [sales, returns, expenses] = await Promise.all([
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
            _id: { month: { $month: '$createdAt' } },
            revenue: { $sum: '$grandTotal' },
            cogs: { $sum: '$totalCost' },
          },
        },
      ]),
      SaleReturn.aggregate([
        {
          $match: {
            owner: req.user._id,
            createdAt: { $gte: start, $lte: end },
            status: 'completed',
          },
        },
        { $unwind: '$items' },
        {
          $group: {
            _id: { month: { $month: '$createdAt' } },
            returnedRevenue: { $sum: '$items.subtotal' },
            returnedCost: { $sum: { $multiply: ['$items.costPrice', '$items.quantity'] } },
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
        { $group: { _id: { month: { $month: '$expenseDate' } }, expenses: { $sum: '$amount' } } },
      ]),
    ]);

    const salesMap = {};
    for (const s of sales) salesMap[s._id.month] = s;
    const returnMap = {};
    for (const r of returns) returnMap[r._id.month] = r;
    const expMap = {};
    for (const e of expenses) expMap[e._id.month] = e.expenses;

    const months = Array.from({ length: 12 }, (_, i) => {
      const m = i + 1;
      const s = salesMap[m] || {};
      const r = returnMap[m] || {};

      const revenue = (s.revenue || 0) - (r.returnedRevenue || 0);
      const cogs = (s.cogs || 0) - (r.returnedCost || 0);
      const grossProfit = revenue - cogs;
      const exp = expMap[m] || 0;

      return {
        month: m,
        grossProfit,
        expenses: exp,
        netProfit: grossProfit - exp,
      };
    });

    return res.json({ year, months });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ================================================================
// SUMMARY
// ================================================================
const getProfitSummary = async (req, res) => {
  try {
    const { from, to } = req.query;
    const summary = await computePL({ from, to, owner: req.user._id });
    return res.json({ from: from || null, to: to || null, ...summary });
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
