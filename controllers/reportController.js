const Category = require('../models/Category');
const Customer = require('../models/Customer');
const Expense = require('../models/Expense');
const Inventory = require('../models/Inventory');
const Product = require('../models/products');
const Purchase = require('../models/Purchase');
const Sale = require('../models/Sale');
const StockMovement = require('../models/StockMovement');
const Supplier = require('../models/Supplier');
const User = require('../models/users');

// ================================================================
// TIMEZONE HELPERS
// ================================================================
// Server MUST run in Asia/Karachi for these to work correctly.
// Add `process.env.TZ = 'Asia/Karachi'` at top of server.js, or set TZ=Asia/Karachi in .env
//
// Behavior:
//   parseLocalStart('2026-09-17') → 2026-09-17 00:00:00.000 PKT
//   parseLocalEnd('2026-09-23')   → 2026-09-23 23:59:59.999 PKT
//   parseLocalStart('2026-09-17T10:00:00Z') → parsed as-is

function parseLocalStart(value) {
  if (!value) return null;
  const str = String(value).trim();

  // Date-only: "YYYY-MM-DD" → local start of day
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (m) {
    const [, y, mo, d] = m;
    return new Date(Number(y), Number(mo) - 1, Number(d), 0, 0, 0, 0);
  }

  // Full ISO with time → respect as-is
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

// Apply both helpers to a query object field.
// Mutates `target` and adds $gte / $lte only if from / to are provided.
function applyDateFilter(target, field, from, to) {
  if (!from && !to) return;
  target[field] = {};
  if (from) target[field].$gte = parseLocalStart(from);
  if (to) target[field].$lte = parseLocalEnd(to);
}

// ================================================================
// PERIOD RANGE (for period-based queries like 'today', 'month', etc.)
// ================================================================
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

// ================================================================
// SALES
// ================================================================
const getSalesByPeriod = async (req, res) => {
  try {
    const { period = 'today', date } = req.query;
    const { start, end } = getRange(period, date);

    const result = await Sale.aggregate([
      {
        $match: {
          owner: req.user._id,
          createdAt: { $gte: start, $lte: end },
          status: 'completed',
        },
      },
      {
        $group: {
          _id: null,
          totalSales: { $sum: '$grandTotal' },
          totalPaid: { $sum: '$paidAmount' },
          totalRemaining: { $sum: '$remainingAmount' },
          totalDiscount: { $sum: '$discount' },
          totalTax: { $sum: '$tax' },
          count: { $sum: 1 },
        },
      },
    ]);

    return res.json({
      period,
      from: start,
      to: end,
      summary: result[0] || {
        totalSales: 0,
        totalPaid: 0,
        totalRemaining: 0,
        totalDiscount: 0,
        totalTax: 0,
        count: 0,
      },
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getDailySales = async (req, res) => {
  try {
    const { from, to } = req.query;
    let start, end;

    if (from && to) {
      start = parseLocalStart(from);
      end = parseLocalEnd(to);
    } else {
      end = new Date();
      end.setHours(23, 59, 59, 999);
      start = new Date();
      start.setDate(start.getDate() - 6);
      start.setHours(0, 0, 0, 0);
    }

    const data = await Sale.aggregate([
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
          totalSales: { $sum: '$grandTotal' },
          totalPaid: { $sum: '$paidAmount' },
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
          totalSales: 1,
          totalPaid: 1,
          count: 1,
        },
      },
    ]);

    return res.json({ from: start, to: end, days: data.length, data });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getWeeklySales = async (req, res) => {
  try {
    const year = Number(req.query.year) || new Date().getFullYear();
    const start = new Date(year, 0, 1);
    const end = new Date(year, 11, 31, 23, 59, 59, 999);

    const data = await Sale.aggregate([
      {
        $match: {
          owner: req.user._id,
          createdAt: { $gte: start, $lte: end },
          status: 'completed',
        },
      },
      {
        $group: {
          _id: { week: { $isoWeek: '$createdAt' }, year: { $isoWeekYear: '$createdAt' } },
          totalSales: { $sum: '$grandTotal' },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.week': 1 } },
    ]);

    return res.json({ year, weeks: data.length, data });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getMonthlySales = async (req, res) => {
  try {
    const year = Number(req.query.year) || new Date().getFullYear();
    const start = new Date(year, 0, 1);
    const end = new Date(year, 11, 31, 23, 59, 59, 999);

    const data = await Sale.aggregate([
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
          totalSales: { $sum: '$grandTotal' },
          totalPaid: { $sum: '$paidAmount' },
          totalRemaining: { $sum: '$remainingAmount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.month': 1 } },
    ]);

    const months = Array.from({ length: 12 }, (_, i) => ({
      month: i + 1,
      totalSales: 0,
      totalPaid: 0,
      totalRemaining: 0,
      count: 0,
    }));

    for (const row of data) {
      months[row._id.month - 1] = {
        month: row._id.month,
        totalSales: row.totalSales,
        totalPaid: row.totalPaid,
        totalRemaining: row.totalRemaining,
        count: row.count,
      };
    }

    return res.json({ year, months });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getYearlySales = async (req, res) => {
  try {
    const data = await Sale.aggregate([
      { $match: { owner: req.user._id, status: 'completed' } },
      {
        $group: {
          _id: { year: { $year: '$createdAt' } },
          totalSales: { $sum: '$grandTotal' },
          totalPaid: { $sum: '$paidAmount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1 } },
    ]);

    return res.json({ years: data.length, data });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getProductWiseSales = async (req, res) => {
  try {
    const { from, to, limit = 20 } = req.query;
    const match = { owner: req.user._id, status: 'completed' };
    applyDateFilter(match, 'createdAt', from, to);

    const data = await Sale.aggregate([
      { $match: match },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.product',
          name: { $first: '$items.name' },
          sku: { $first: '$items.sku' },
          quantity: { $sum: '$items.quantity' },
          revenue: { $sum: '$items.subtotal' },
          timesOrdered: { $sum: 1 },
        },
      },
      { $sort: { revenue: -1 } },
      { $limit: Number(limit) },
    ]);

    return res.json({ count: data.length, data });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getCustomerWiseSales = async (req, res) => {
  try {
    const { from, to, limit = 20 } = req.query;
    const match = { owner: req.user._id, status: 'completed' };
    applyDateFilter(match, 'createdAt', from, to);

    const data = await Sale.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$customer',
          customerName: { $first: '$customerName' },
          customerPhone: { $first: '$customerPhone' },
          totalSales: { $sum: '$grandTotal' },
          totalPaid: { $sum: '$paidAmount' },
          totalRemaining: { $sum: '$remainingAmount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { totalSales: -1 } },
      { $limit: Number(limit) },
    ]);

    return res.json({ count: data.length, data });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getCategoryWiseSales = async (req, res) => {
  try {
    const { from, to } = req.query;
    const match = { owner: req.user._id, status: 'completed' };
    applyDateFilter(match, 'createdAt', from, to);

    const data = await Sale.aggregate([
      { $match: match },
      { $unwind: '$items' },
      {
        $lookup: {
          from: 'products',
          let: { prodId: '$items.product' },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ['$_id', '$$prodId'] },
                owner: req.user._id,
              },
            },
          ],
          as: 'productDoc',
        },
      },
      { $unwind: { path: '$productDoc', preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: 'categories',
          let: { catId: '$productDoc.category' },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ['$_id', '$$catId'] },
                owner: req.user._id,
              },
            },
          ],
          as: 'categoryDoc',
        },
      },
      { $unwind: { path: '$categoryDoc', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: '$categoryDoc._id',
          categoryName: { $first: '$categoryDoc.name' },
          quantity: { $sum: '$items.quantity' },
          revenue: { $sum: '$items.subtotal' },
          count: { $sum: 1 },
        },
      },
      { $sort: { revenue: -1 } },
    ]);

    return res.json({ count: data.length, data });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ================================================================
// PURCHASES
// ================================================================
const getPurchasesByPeriod = async (req, res) => {
  try {
    const { period = 'month', date } = req.query;
    const { start, end } = getRange(period, date);

    const result = await Purchase.aggregate([
      {
        $match: {
          owner: req.user._id,
          createdAt: { $gte: start, $lte: end },
          status: 'completed',
        },
      },
      {
        $group: {
          _id: null,
          totalPurchases: { $sum: '$grandTotal' },
          totalPaid: { $sum: '$paidAmount' },
          totalRemaining: { $sum: '$remainingAmount' },
          count: { $sum: 1 },
        },
      },
    ]);

    return res.json({
      period,
      from: start,
      to: end,
      summary: result[0] || {
        totalPurchases: 0,
        totalPaid: 0,
        totalRemaining: 0,
        count: 0,
      },
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getDailyPurchases = async (req, res) => {
  try {
    const { from, to } = req.query;
    let start, end;

    if (from && to) {
      start = parseLocalStart(from);
      end = parseLocalEnd(to);
    } else {
      end = new Date();
      end.setHours(23, 59, 59, 999);
      start = new Date();
      start.setDate(start.getDate() - 6);
      start.setHours(0, 0, 0, 0);
    }

    const data = await Purchase.aggregate([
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
          totalPurchases: { $sum: '$grandTotal' },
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
          totalPurchases: 1,
          count: 1,
        },
      },
    ]);

    return res.json({ from: start, to: end, days: data.length, data });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getMonthlyPurchases = async (req, res) => {
  try {
    const year = Number(req.query.year) || new Date().getFullYear();
    const start = new Date(year, 0, 1);
    const end = new Date(year, 11, 31, 23, 59, 59, 999);

    const data = await Purchase.aggregate([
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
          totalPurchases: { $sum: '$grandTotal' },
          totalPaid: { $sum: '$paidAmount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.month': 1 } },
    ]);

    const months = Array.from({ length: 12 }, (_, i) => ({
      month: i + 1,
      totalPurchases: 0,
      totalPaid: 0,
      count: 0,
    }));

    for (const row of data) {
      months[row._id.month - 1] = {
        month: row._id.month,
        totalPurchases: row.totalPurchases,
        totalPaid: row.totalPaid,
        count: row.count,
      };
    }

    return res.json({ year, months });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getSupplierWisePurchases = async (req, res) => {
  try {
    const { from, to, limit = 20 } = req.query;
    const match = { owner: req.user._id, status: 'completed' };
    applyDateFilter(match, 'createdAt', from, to);

    const data = await Purchase.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$supplier',
          supplierName: { $first: '$supplierName' },
          supplierPhone: { $first: '$supplierPhone' },
          totalPurchases: { $sum: '$grandTotal' },
          totalPaid: { $sum: '$paidAmount' },
          totalRemaining: { $sum: '$remainingAmount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { totalPurchases: -1 } },
      { $limit: Number(limit) },
    ]);

    return res.json({ count: data.length, data });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getProductWisePurchases = async (req, res) => {
  try {
    const { from, to, limit = 20 } = req.query;
    const match = { owner: req.user._id, status: 'completed' };
    applyDateFilter(match, 'createdAt', from, to);

    const data = await Purchase.aggregate([
      { $match: match },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.product',
          name: { $first: '$items.name' },
          sku: { $first: '$items.sku' },
          quantity: { $sum: '$items.quantity' },
          totalSpent: { $sum: '$items.subtotal' },
          timesOrdered: { $sum: 1 },
        },
      },
      { $sort: { totalSpent: -1 } },
      { $limit: Number(limit) },
    ]);

    return res.json({ count: data.length, data });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ================================================================
// INVENTORY
// ================================================================
const getCurrentInventory = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const [items, total] = await Promise.all([
      Inventory.find({ owner: req.user._id })
        .populate('product', 'name sku sellingPrice purchasePrice category')
        .sort('-currentStock')
        .skip(skip)
        .limit(limitNum),
      Inventory.countDocuments({ owner: req.user._id }),
    ]);

    return res.json({
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      count: items.length,
      items,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getInventoryValue = async (req, res) => {
  try {
    const result = await Inventory.aggregate([
      { $match: { owner: req.user._id } },
      {
        $group: {
          _id: null,
          totalQuantity: { $sum: '$currentStock' },
          totalCostValue: {
            $sum: { $multiply: ['$currentStock', '$costPrice'] },
          },
          totalItems: { $sum: 1 },
        },
      },
    ]);

    return res.json(result[0] || { totalQuantity: 0, totalCostValue: 0, totalItems: 0 });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getLowStockProducts = async (req, res) => {
  try {
    const items = await Inventory.find({
      owner: req.user._id,
      $expr: { $lte: ['$currentStock', '$minimumStockLevel'] },
      currentStock: { $gt: 0 },
    })
      .populate('product', 'name sku category sellingPrice')
      .sort('currentStock');

    return res.json({ count: items.length, items });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getOutOfStockProducts = async (req, res) => {
  try {
    const items = await Inventory.find({ owner: req.user._id, currentStock: 0 })
      .populate('product', 'name sku category sellingPrice')
      .sort('updatedAt');

    return res.json({ count: items.length, items });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getStockMovements = async (req, res) => {
  try {
    const { product, type, from, to, page = 1, limit = 30 } = req.query;

    const query = { owner: req.user._id };
    if (product) query.product = product;
    if (type) query.type = type;
    applyDateFilter(query, 'transactionDate', from, to);

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const [movements, total] = await Promise.all([
      StockMovement.find(query)
        .populate('product', 'name sku')
        .populate('performedBy', 'username')
        .sort('-transactionDate')
        .skip(skip)
        .limit(limitNum),
      StockMovement.countDocuments(query),
    ]);

    return res.json({
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      count: movements.length,
      movements,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ================================================================
// FINANCIAL
// ================================================================
const getProfitReport = async (req, res) => {
  try {
    const { from, to } = req.query;

    const saleMatch = { owner: req.user._id, status: 'completed' };
    const purchaseMatch = { owner: req.user._id, status: 'completed' };
    const expenseMatch = { owner: req.user._id, status: 'active' };

    applyDateFilter(saleMatch, 'createdAt', from, to);
    applyDateFilter(purchaseMatch, 'createdAt', from, to);
    applyDateFilter(expenseMatch, 'expenseDate', from, to);

    const [sales, purchases, expenses] = await Promise.all([
      Sale.aggregate([
        { $match: saleMatch },
        {
          $group: {
            _id: null,
            revenue: { $sum: '$grandTotal' },
            count: { $sum: 1 },
          },
        },
      ]),
      Purchase.aggregate([
        { $match: purchaseMatch },
        {
          $group: {
            _id: null,
            cogs: { $sum: '$grandTotal' },
            count: { $sum: 1 },
          },
        },
      ]),
      Expense.aggregate([
        { $match: expenseMatch },
        {
          $group: {
            _id: null,
            expenses: { $sum: '$amount' },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const revenue = sales[0]?.revenue || 0;
    const cogs = purchases[0]?.cogs || 0;
    const expenseTotal = expenses[0]?.expenses || 0;
    const grossProfit = revenue - cogs;
    const netProfit = grossProfit - expenseTotal;

    return res.json({
      from: from || null,
      to: to || null,
      revenue,
      cogs,
      grossProfit,
      grossMargin: revenue ? ((grossProfit / revenue) * 100).toFixed(2) : 0,
      expenses: expenseTotal,
      netProfit,
      netMargin: revenue ? ((netProfit / revenue) * 100).toFixed(2) : 0,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getExpenseReport = async (req, res) => {
  try {
    const { from, to } = req.query;

    const match = { owner: req.user._id, status: 'active' };
    applyDateFilter(match, 'expenseDate', from, to);

    const byCategory = await Expense.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$category',
          categoryName: { $first: '$categoryName' },
          total: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { total: -1 } },
    ]);

    const byMethod = await Expense.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$paymentMethod',
          total: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { total: -1 } },
    ]);

    const total = await Expense.aggregate([
      { $match: match },
      { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]);

    return res.json({
      from: from || null,
      to: to || null,
      overall: total[0] || { total: 0, count: 0 },
      byCategory,
      byMethod,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getReceivables = async (req, res) => {
  try {
    const customers = await Customer.find({
      owner: req.user._id,
      currentBalance: { $gt: 0 },
    })
      .select('name phone currentBalance creditLimit customerType')
      .sort('-currentBalance');

    const total = customers.reduce((sum, c) => sum + c.currentBalance, 0);

    return res.json({
      count: customers.length,
      totalReceivable: total,
      customers,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getPayables = async (req, res) => {
  try {
    const suppliers = await Supplier.find({
      owner: req.user._id,
      currentBalance: { $gt: 0 },
    })
      .select('name phone company currentBalance creditLimit')
      .sort('-currentBalance');

    const total = suppliers.reduce((sum, s) => sum + s.currentBalance, 0);

    return res.json({
      count: suppliers.length,
      totalPayable: total,
      suppliers,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getCashFlow = async (req, res) => {
  try {
    const { from, to } = req.query;

    const match = { owner: req.user._id };
    applyDateFilter(match, 'createdAt', from, to);

    const CustomerLedger = require('../models/CustomerLedger');
    const SupplierLedger = require('../models/SupplierLedger');

    const salesCash = await Sale.aggregate([
      { $match: { ...match, status: 'completed', paymentMethod: 'cash' } },
      { $group: { _id: null, total: { $sum: '$paidAmount' } } },
    ]);

    const customerCash = await CustomerLedger.aggregate([
      { $match: { ...match, type: 'payment', paymentMethod: 'cash' } },
      { $group: { _id: null, total: { $sum: '$credit' } } },
    ]);

    const supplierCash = await SupplierLedger.aggregate([
      { $match: { ...match, type: 'payment', paymentMethod: 'cash' } },
      { $group: { _id: null, total: { $sum: '$debit' } } },
    ]);

    const expenseCash = await Expense.aggregate([
      {
        $match: {
          ...match,
          status: 'active',
          paymentMethod: 'cash',
        },
      },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]);

    const cashIn = (salesCash[0]?.total || 0) + (customerCash[0]?.total || 0);
    const cashOut = (supplierCash[0]?.total || 0) + (expenseCash[0]?.total || 0);

    return res.json({
      from: from || null,
      to: to || null,
      cashIn: {
        sales: salesCash[0]?.total || 0,
        customerPayments: customerCash[0]?.total || 0,
        total: cashIn,
      },
      cashOut: {
        supplierPayments: supplierCash[0]?.total || 0,
        expenses: expenseCash[0]?.total || 0,
        total: cashOut,
      },
      netCashFlow: cashIn - cashOut,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ================================================================
// DASHBOARD
// ================================================================
const getDashboard = async (req, res) => {
  try {
    const now = new Date();

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const yearStart = new Date();
    yearStart.setMonth(0, 1);
    yearStart.setHours(0, 0, 0, 0);

    const owner = await User.findById(req.user._id);

    const ownerId = req.user._id;

    // ---------- reusable aggregations ----------
    const salesAgg = from =>
      Sale.aggregate([
        { $match: { owner: ownerId, createdAt: { $gte: from }, status: 'completed' } },
        { $group: { _id: null, total: { $sum: '$grandTotal' }, count: { $sum: 1 } } },
      ]);

    const purchasesAgg = from =>
      Purchase.aggregate([
        { $match: { owner: ownerId, createdAt: { $gte: from }, status: 'completed' } },
        { $group: { _id: null, total: { $sum: '$grandTotal' }, count: { $sum: 1 } } },
      ]);

    const expensesAgg = from =>
      Expense.aggregate([
        { $match: { owner: ownerId, expenseDate: { $gte: from }, status: 'active' } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]);

    // COGS = sum of (costPrice × qty) on completed sale items in range.
    // Adjust field names to match your SaleItem schema if needed.
    const cogsAgg = from =>
      Sale.aggregate([
        { $match: { owner: ownerId, createdAt: { $gte: from }, status: 'completed' } },
        { $unwind: '$items' },
        {
          $group: {
            _id: null,
            total: {
              $sum: {
                $multiply: [
                  { $ifNull: ['$items.costPrice', 0] },
                  { $ifNull: ['$items.quantity', 0] },
                ],
              },
            },
          },
        },
      ]);

    const [
      todaySales,
      monthSales,
      yearSales,
      allSales,

      todayPurchases,
      monthPurchases,
      yearPurchases,
      allPurchases,

      todayExpenses,
      monthExpenses,
      yearExpenses,
      allExpenses,

      todayCogs,
      monthCogs,
      yearCogs,
      allCogs,

      totalCustomers,
      totalSuppliers,
      totalProducts,
      lowStockCount,
      outOfStockCount,
      totalReceivable,
      totalPayable,
    ] = await Promise.all([
      salesAgg(todayStart),
      salesAgg(monthStart),
      salesAgg(yearStart),
      salesAgg(new Date(0)), // epoch = all-time

      purchasesAgg(todayStart),
      purchasesAgg(monthStart),
      purchasesAgg(yearStart),
      purchasesAgg(new Date(0)),

      expensesAgg(todayStart),
      expensesAgg(monthStart),
      expensesAgg(yearStart),
      expensesAgg(new Date(0)),

      cogsAgg(todayStart),
      cogsAgg(monthStart),
      cogsAgg(yearStart),
      cogsAgg(new Date(0)),

      Customer.countDocuments({ owner: ownerId, status: 'active' }),
      Supplier.countDocuments({ owner: ownerId, status: 'active' }),
      Product.countDocuments({ owner: ownerId, status: 'active' }),
      Inventory.countDocuments({
        owner: ownerId,
        $expr: {
          $and: [{ $lte: ['$currentStock', '$minimumStockLevel'] }, { $gt: ['$currentStock', 0] }],
        },
      }),
      Inventory.countDocuments({ owner: ownerId, currentStock: 0 }),
      Customer.aggregate([
        { $match: { owner: ownerId, currentBalance: { $gt: 0 } } },
        { $group: { _id: null, total: { $sum: '$currentBalance' } } },
      ]),
      Supplier.aggregate([
        { $match: { owner: ownerId, currentBalance: { $gt: 0 } } },
        { $group: { _id: null, total: { $sum: '$currentBalance' } } },
      ]),
    ]);

    // ---------- shape a bucket ----------
    const bucket = (salesArr, purchArr, expArr, cogsArr) => {
      const sales = salesArr[0] || { total: 0, count: 0 };
      const purchases = purchArr[0] || { total: 0, count: 0 };
      const expenses = expArr[0] || { total: 0 };
      const cogs = cogsArr[0]?.total || 0;

      const grossProfit = (sales.total || 0) - cogs;
      const netProfit = grossProfit - (expenses.total || 0);

      return {
        sales: { total: sales.total || 0, count: sales.count || 0 },
        purchases: { total: purchases.total || 0, count: purchases.count || 0 },
        expenses: { total: expenses.total || 0 },
        cogs,
        grossProfit,
        netProfit,
      };
    };

    return res.json({
      owner: {
        _id: req.user._id,
        name: owner?.username,
        email: owner?.email || null,
      },
      today: bucket(todaySales, todayPurchases, todayExpenses, todayCogs),
      month: bucket(monthSales, monthPurchases, monthExpenses, monthCogs),
      year: bucket(yearSales, yearPurchases, yearExpenses, yearCogs),
      all: bucket(allSales, allPurchases, allExpenses, allCogs),
      totals: {
        customers: totalCustomers,
        suppliers: totalSuppliers,
        products: totalProducts,
        lowStock: lowStockCount,
        outOfStock: outOfStockCount,
        receivables: totalReceivable[0]?.total || 0,
        payables: totalPayable[0]?.total || 0,
      },
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getDashboard,
  getSalesByPeriod,
  getDailySales,
  getWeeklySales,
  getMonthlySales,
  getYearlySales,
  getProductWiseSales,
  getCustomerWiseSales,
  getCategoryWiseSales,
  getPurchasesByPeriod,
  getDailyPurchases,
  getMonthlyPurchases,
  getSupplierWisePurchases,
  getProductWisePurchases,
  getCurrentInventory,
  getInventoryValue,
  getLowStockProducts,
  getOutOfStockProducts,
  getStockMovements,
  getProfitReport,
  getExpenseReport,
  getReceivables,
  getPayables,
  getCashFlow,
};
