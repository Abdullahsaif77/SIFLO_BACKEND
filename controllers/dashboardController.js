const CashSession = require('../models/CashSession');
const CashTransaction = require('../models/CashTransaction');
const Customer = require('../models/Customer');
const Expense = require('../models/Expense');
const Inventory = require('../models/Inventory');
const Purchase = require('../models/Purchase');
const Sale = require('../models/Sale');
const SaleReturn = require('../models/SaleReturn'); // ✅ FIX: was missing
const Supplier = require('../models/Supplier');

function startOfDay(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfDay(date = new Date()) {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

function startOfMonth(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function endOfMonth(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);
}

// ================================================================
// ✅ FIX: shared helper — net sales / cogs / profit for a period
// ================================================================
async function getSalesMetrics({ owner, start, end }) {
  const [salesAgg, returnsAgg] = await Promise.all([
    Sale.aggregate([
      {
        $match: {
          owner,
          createdAt: { $gte: start, $lte: end },
          status: { $in: ['completed', 'returned'] }, // include returned, exclude cancelled
        },
      },
      {
        $group: {
          _id: null,
          grossRevenue: { $sum: '$grandTotal' },
          grossCost: { $sum: '$totalCost' },
          grossProfit: { $sum: '$totalProfit' },
          paid: { $sum: '$paidAmount' },
          remaining: { $sum: '$remainingAmount' },
          count: { $sum: 1 },
        },
      },
    ]),
    SaleReturn.aggregate([
      {
        $match: {
          owner,
          createdAt: { $gte: start, $lte: end },
          status: 'completed',
        },
      },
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
  ]);

  const s = salesAgg[0] || {};
  const r = returnsAgg[0] || {};

  const grossRevenue = s.grossRevenue || 0;
  const returnedRevenue = r.returnedRevenue || 0;
  const revenue = grossRevenue - returnedRevenue;

  const grossCost = s.grossCost || 0;
  const returnedCost = r.returnedCost || 0;
  const cost = grossCost - returnedCost;

  const profit = revenue - cost;

  return {
    revenue,
    cost,
    profit,
    paid: s.paid || 0,
    remaining: s.remaining || 0,
    count: s.count || 0,
    returnedRevenue,
    returnedCost,
    returnCount: r.returnCount || 0,
  };
}

const getDashboard = async (req, res) => {
  try {
    const todayStart = startOfDay();
    const todayEnd = endOfDay();
    const monthStart = startOfMonth();
    const monthEnd = endOfMonth();

    const [
      todaySales,
      todayPurchasesAgg,
      todayExpensesAgg,
      monthSales,
      monthPurchasesAgg,
      monthExpensesAgg,
      inventoryValueAgg,
      receivablesAgg,
      payablesAgg,
      lowStockCount,
      outOfStockCount,
      totalCustomers,
      totalSuppliers,
      totalProducts,
      openSession,
    ] = await Promise.all([
      // ✅ FIX: net sales (returns subtracted)
      getSalesMetrics({ owner: req.user._id, start: todayStart, end: todayEnd }),

      Purchase.aggregate([
        {
          $match: {
            owner: req.user._id,
            createdAt: { $gte: todayStart, $lte: todayEnd },
            status: 'completed',
          },
        },
        {
          $group: {
            _id: null,
            total: { $sum: '$grandTotal' },
            paid: { $sum: '$paidAmount' },
            remaining: { $sum: '$remainingAmount' },
            count: { $sum: 1 },
          },
        },
      ]),
      Expense.aggregate([
        {
          $match: {
            owner: req.user._id,
            expenseDate: { $gte: todayStart, $lte: todayEnd },
            status: 'active',
          },
        },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),

      // ✅ FIX: net month sales
      getSalesMetrics({ owner: req.user._id, start: monthStart, end: monthEnd }),

      Purchase.aggregate([
        {
          $match: {
            owner: req.user._id,
            createdAt: { $gte: monthStart, $lte: monthEnd },
            status: 'completed',
          },
        },
        { $group: { _id: null, total: { $sum: '$grandTotal' }, count: { $sum: 1 } } },
      ]),
      Expense.aggregate([
        {
          $match: {
            owner: req.user._id,
            expenseDate: { $gte: monthStart, $lte: monthEnd },
            status: 'active',
          },
        },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
      Inventory.aggregate([
        { $match: { owner: req.user._id } },
        {
          $group: {
            _id: null,
            totalQuantity: { $sum: '$currentStock' },
            totalValue: { $sum: { $multiply: ['$currentStock', '$costPrice'] } },
            items: { $sum: 1 },
          },
        },
      ]),
      Customer.aggregate([
        { $match: { owner: req.user._id, currentBalance: { $gt: 0 } } },
        { $group: { _id: null, total: { $sum: '$currentBalance' }, count: { $sum: 1 } } },
      ]),
      Supplier.aggregate([
        { $match: { owner: req.user._id, currentBalance: { $gt: 0 } } },
        { $group: { _id: null, total: { $sum: '$currentBalance' }, count: { $sum: 1 } } },
      ]),
      Inventory.countDocuments({
        owner: req.user._id,
        $expr: {
          $and: [{ $lte: ['$currentStock', '$minimumStockLevel'] }, { $gt: ['$currentStock', 0] }],
        },
      }),
      Inventory.countDocuments({ owner: req.user._id, currentStock: 0 }),
      Customer.countDocuments({ owner: req.user._id, status: 'active' }),
      Supplier.countDocuments({ owner: req.user._id, status: 'active' }),
      Inventory.countDocuments({ owner: req.user._id }),
      CashSession.findOne({ owner: req.user._id, status: 'open' }).sort('-sessionDate'),
    ]);

    const todayPurchases = todayPurchasesAgg[0] || { total: 0, paid: 0, remaining: 0, count: 0 };
    const todayExpenses = todayExpensesAgg[0] || { total: 0, count: 0 };
    const monthPurchases = monthPurchasesAgg[0] || { total: 0, count: 0 };
    const monthExpenses = monthExpensesAgg[0] || { total: 0, count: 0 };
    const inventoryValue = inventoryValueAgg[0] || { totalQuantity: 0, totalValue: 0, items: 0 };
    const receivables = receivablesAgg[0] || { total: 0, count: 0 };
    const payables = payablesAgg[0] || { total: 0, count: 0 };

    const todayNetProfit = todaySales.profit - todayExpenses.total;
    const monthNetProfit = monthSales.profit - monthExpenses.total;

    return res.json({
      today: {
        sales: todaySales,
        purchases: todayPurchases,
        expenses: todayExpenses,
        grossProfit: todaySales.profit,
        netProfit: todayNetProfit,
      },
      month: {
        sales: monthSales,
        purchases: monthPurchases,
        expenses: monthExpenses,
        grossProfit: monthSales.profit,
        netProfit: monthNetProfit,
      },
      inventory: {
        items: inventoryValue.items,
        totalQuantity: inventoryValue.totalQuantity,
        totalValue: inventoryValue.totalValue,
        lowStock: lowStockCount,
        outOfStock: outOfStockCount,
      },
      accounts: {
        receivables: receivables.total,
        receivablesCount: receivables.count,
        payables: payables.total,
        payablesCount: payables.count,
      },
      totals: {
        customers: totalCustomers,
        suppliers: totalSuppliers,
        products: totalProducts,
      },
      cash: {
        currentBalance: openSession ? openSession.expectedCash : 0,
        openSession: openSession || null,
      },
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ================================================================
// ✅ FIXED getTodaySales — returns subtracted
// ================================================================
const getTodaySales = async (req, res) => {
  try {
    const start = startOfDay();
    const end = endOfDay();
    const metrics = await getSalesMetrics({ owner: req.user._id, start, end });
    return res.json(metrics);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getTodayPurchases = async (req, res) => {
  try {
    const start = startOfDay();
    const end = endOfDay();

    const result = await Purchase.aggregate([
      {
        $match: { owner: req.user._id, createdAt: { $gte: start, $lte: end }, status: 'completed' },
      },
      {
        $group: {
          _id: null,
          total: { $sum: '$grandTotal' },
          paid: { $sum: '$paidAmount' },
          remaining: { $sum: '$remainingAmount' },
          count: { $sum: 1 },
        },
      },
    ]);

    return res.json(result[0] || { total: 0, paid: 0, remaining: 0, count: 0 });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getTodayExpenses = async (req, res) => {
  try {
    const start = startOfDay();
    const end = endOfDay();

    const result = await Expense.aggregate([
      {
        $match: { owner: req.user._id, expenseDate: { $gte: start, $lte: end }, status: 'active' },
      },
      { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]);

    return res.json(result[0] || { total: 0, count: 0 });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ================================================================
// ✅ FIXED getTodayProfit — returns subtracted
// ================================================================
const getTodayProfit = async (req, res) => {
  try {
    const start = startOfDay();
    const end = endOfDay();

    const [metrics, expensesAgg] = await Promise.all([
      getSalesMetrics({ owner: req.user._id, start, end }),
      Expense.aggregate([
        {
          $match: {
            owner: req.user._id,
            expenseDate: { $gte: start, $lte: end },
            status: 'active',
          },
        },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
    ]);

    const expenses = expensesAgg[0]?.total || 0;

    return res.json({
      revenue: metrics.revenue,
      cogs: metrics.cost,
      grossProfit: metrics.profit,
      expenses,
      netProfit: metrics.profit - expenses,
      grossMargin:
        metrics.revenue > 0 ? Number(((metrics.profit / metrics.revenue) * 100).toFixed(2)) : 0,
      netMargin:
        metrics.revenue > 0
          ? Number((((metrics.profit - expenses) / metrics.revenue) * 100).toFixed(2))
          : 0,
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
          totalCostValue: { $sum: { $multiply: ['$currentStock', '$costPrice'] } },
          items: { $sum: 1 },
        },
      },
    ]);

    return res.json(result[0] || { totalQuantity: 0, totalCostValue: 0, items: 0 });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getReceivables = async (req, res) => {
  try {
    const result = await Customer.aggregate([
      { $match: { owner: req.user._id, currentBalance: { $gt: 0 } } },
      { $group: { _id: null, total: { $sum: '$currentBalance' }, count: { $sum: 1 } } },
    ]);

    const top = await Customer.find({ owner: req.user._id, currentBalance: { $gt: 0 } })
      .select('name phone currentBalance')
      .sort('-currentBalance')
      .limit(10);

    return res.json({
      total: result[0]?.total || 0,
      count: result[0]?.count || 0,
      topCustomers: top,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getPayables = async (req, res) => {
  try {
    const result = await Supplier.aggregate([
      { $match: { owner: req.user._id, currentBalance: { $gt: 0 } } },
      { $group: { _id: null, total: { $sum: '$currentBalance' }, count: { $sum: 1 } } },
    ]);

    const top = await Supplier.find({ owner: req.user._id, currentBalance: { $gt: 0 } })
      .select('name phone company currentBalance')
      .sort('-currentBalance')
      .limit(10);

    return res.json({
      total: result[0]?.total || 0,
      count: result[0]?.count || 0,
      topSuppliers: top,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getCashBalance = async (req, res) => {
  try {
    const openSession = await CashSession.findOne({
      owner: req.user._id,
      status: 'open',
    }).sort('-sessionDate');

    const latestTx = await CashTransaction.findOne({ owner: req.user._id }).sort(
      '-transactionDate'
    );

    return res.json({
      currentBalance: openSession ? openSession.expectedCash : latestTx ? latestTx.balanceAfter : 0,
      openSession: openSession || null,
      lastTransaction: latestTx || null,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getLowStockProducts = async (req, res) => {
  try {
    const { limit = 100 } = req.query;

    const items = await Inventory.find({
      owner: req.user._id,
      $expr: {
        $and: [{ $lte: ['$currentStock', '$minimumStockLevel'] }, { $gt: ['$currentStock', 0] }],
      },
    })
      .populate('product', 'name sku category sellingPrice')
      .sort('currentStock')
      .limit(Number(limit));

    const totalCount = await Inventory.countDocuments({
      owner: req.user._id,
      $expr: {
        $and: [{ $lte: ['$currentStock', '$minimumStockLevel'] }, { $gt: ['$currentStock', 0] }],
      },
    });

    return res.json({
      count: totalCount,
      showing: items.length,
      items,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getRecentSales = async (req, res) => {
  try {
    const { limit = 100 } = req.query;

    const sales = await Sale.find({ owner: req.user._id, status: 'completed' })
      .populate('customer', 'name phone')
      .populate('cashier', 'username')
      .sort('-createdAt')
      .limit(Number(limit));

    return res.json({ count: sales.length, sales });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getRecentPurchases = async (req, res) => {
  try {
    const { limit = 100 } = req.query;

    const purchases = await Purchase.find({ owner: req.user._id, status: 'completed' })
      .populate('supplier', 'name phone company')
      .populate('createdBy', 'username')
      .sort('-createdAt')
      .limit(Number(limit));

    return res.json({ count: purchases.length, purchases });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ================================================================
// ✅ FIXED getSalesChart — returns subtracted
// ================================================================
const getSalesChart = async (req, res) => {
  try {
    const { period = '7d' } = req.query;

    let start;
    let groupBy;

    const end = endOfDay();

    if (period === '7d') {
      start = startOfDay(new Date(Date.now() - 6 * 24 * 60 * 60 * 1000));
      groupBy = {
        year: { $year: '$createdAt' },
        month: { $month: '$createdAt' },
        day: { $dayOfMonth: '$createdAt' },
      };
    } else if (period === '30d') {
      start = startOfDay(new Date(Date.now() - 29 * 24 * 60 * 60 * 1000));
      groupBy = {
        year: { $year: '$createdAt' },
        month: { $month: '$createdAt' },
        day: { $dayOfMonth: '$createdAt' },
      };
    } else if (period === '12m') {
      start = startOfMonth(new Date());
      start.setMonth(start.getMonth() - 11);
      groupBy = {
        year: { $year: '$createdAt' },
        month: { $month: '$createdAt' },
      };
    } else {
      start = startOfDay();
      groupBy = {
        year: { $year: '$createdAt' },
        month: { $month: '$createdAt' },
        day: { $dayOfMonth: '$createdAt' },
      };
    }

    const [salesData, returnsData] = await Promise.all([
      Sale.aggregate([
        {
          $match: {
            owner: req.user._id,
            createdAt: { $gte: start, $lte: end },
            status: { $in: ['completed', 'returned'] },
          },
        },
        {
          $group: {
            _id: groupBy,
            revenue: { $sum: '$grandTotal' },
            profit: { $sum: '$totalProfit' },
            count: { $sum: 1 },
          },
        },
        { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } },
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
    ]);

    const returnMap = {};
    for (const r of returnsData) {
      const k =
        period === '12m'
          ? `${r._id.year}-${r._id.month}`
          : `${r._id.year}-${r._id.month}-${r._id.day}`;
      returnMap[k] = r;
    }

    const data = salesData.map(row => {
      const k =
        period === '12m'
          ? `${row._id.year}-${row._id.month}`
          : `${row._id.year}-${row._id.month}-${row._id.day}`;
      const r = returnMap[k] || { returnedRevenue: 0, returnedCost: 0 };

      const netRevenue = row.revenue - r.returnedRevenue;
      const netProfit = row.profit - (r.returnedRevenue - r.returnedCost);

      const label =
        period === '12m'
          ? `${row._id.year}-${String(row._id.month).padStart(2, '0')}`
          : `${row._id.year}-${String(row._id.month).padStart(2, '0')}-${String(
              row._id.day
            ).padStart(2, '0')}`;

      return {
        label,
        revenue: netRevenue,
        profit: netProfit,
        count: row.count,
      };
    });

    return res.json({
      period,
      from: start,
      to: end,
      points: data.length,
      data,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ================================================================
// ✅ FIXED getProfitChart — returns subtracted
// ================================================================
const getProfitChart = async (req, res) => {
  try {
    const { period = '7d' } = req.query;

    let start;
    let groupBy;

    const end = endOfDay();

    if (period === '7d') {
      start = startOfDay(new Date(Date.now() - 6 * 24 * 60 * 60 * 1000));
      groupBy = {
        year: { $year: '$createdAt' },
        month: { $month: '$createdAt' },
        day: { $dayOfMonth: '$createdAt' },
      };
    } else if (period === '30d') {
      start = startOfDay(new Date(Date.now() - 29 * 24 * 60 * 60 * 1000));
      groupBy = {
        year: { $year: '$createdAt' },
        month: { $month: '$createdAt' },
        day: { $dayOfMonth: '$createdAt' },
      };
    } else if (period === '12m') {
      start = startOfMonth(new Date());
      start.setMonth(start.getMonth() - 11);
      groupBy = {
        year: { $year: '$createdAt' },
        month: { $month: '$createdAt' },
      };
    } else {
      start = startOfDay();
      groupBy = {
        year: { $year: '$createdAt' },
        month: { $month: '$createdAt' },
        day: { $dayOfMonth: '$createdAt' },
      };
    }

    const [salesData, returnsData, expenseData] = await Promise.all([
      Sale.aggregate([
        {
          $match: {
            owner: req.user._id,
            createdAt: { $gte: start, $lte: end },
            status: { $in: ['completed', 'returned'] },
          },
        },
        {
          $group: {
            _id: groupBy,
            revenue: { $sum: '$grandTotal' },
            cogs: { $sum: '$totalCost' },
            grossProfit: { $sum: '$totalProfit' },
          },
        },
        { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } },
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

    const returnMap = {};
    for (const r of returnsData) {
      const key =
        period === '12m'
          ? `${r._id.year}-${r._id.month}`
          : `${r._id.year}-${r._id.month}-${r._id.day}`;
      returnMap[key] = r;
    }

    const expenseMap = {};
    for (const e of expenseData) {
      const key =
        period === '12m'
          ? `${e._id.year}-${e._id.month}`
          : `${e._id.year}-${e._id.month}-${e._id.day}`;
      expenseMap[key] = e.expenses;
    }

    const data = salesData.map(row => {
      const key =
        period === '12m'
          ? `${row._id.year}-${row._id.month}`
          : `${row._id.year}-${row._id.month}-${row._id.day}`;
      const r = returnMap[key] || { returnedRevenue: 0, returnedCost: 0 };
      const expenses = expenseMap[key] || 0;

      const netRevenue = row.revenue - r.returnedRevenue;
      const netCogs = row.cogs - r.returnedCost;
      const netGrossProfit = netRevenue - netCogs;
      const netProfit = netGrossProfit - expenses;

      const label =
        period === '12m'
          ? `${row._id.year}-${String(row._id.month).padStart(2, '0')}`
          : `${row._id.year}-${String(row._id.month).padStart(2, '0')}-${String(
              row._id.day
            ).padStart(2, '0')}`;

      return {
        label,
        revenue: netRevenue,
        cogs: netCogs,
        grossProfit: netGrossProfit,
        expenses,
        netProfit,
      };
    });

    return res.json({
      period,
      from: start,
      to: end,
      points: data.length,
      data,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getDashboard,
  getTodaySales,
  getTodayPurchases,
  getTodayExpenses,
  getTodayProfit,
  getInventoryValue,
  getReceivables,
  getPayables,
  getCashBalance,
  getLowStockProducts,
  getRecentSales,
  getRecentPurchases,
  getSalesChart,
  getProfitChart,
};
