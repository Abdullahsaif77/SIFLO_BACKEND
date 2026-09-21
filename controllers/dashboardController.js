const CashSession = require('../models/CashSession');
const CashTransaction = require('../models/CashTransaction');
const Customer = require('../models/Customer');
const Expense = require('../models/Expense');
const Inventory = require('../models/Inventory');
const Purchase = require('../models/Purchase');
const Sale = require('../models/Sale');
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

const getDashboard = async (req, res) => {
  try {
    const todayStart = startOfDay();
    const todayEnd = endOfDay();
    const monthStart = startOfMonth();
    const monthEnd = endOfMonth();

    const [
      todaySalesAgg,
      todayPurchasesAgg,
      todayExpensesAgg,
      monthSalesAgg,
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
      Sale.aggregate([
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
            revenue: { $sum: '$grandTotal' },
            cost: { $sum: '$totalCost' },
            profit: { $sum: '$totalProfit' },
            paid: { $sum: '$paidAmount' },
            remaining: { $sum: '$remainingAmount' },
            count: { $sum: 1 },
          },
        },
      ]),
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
      Sale.aggregate([
        {
          $match: {
            owner: req.user._id,
            createdAt: { $gte: monthStart, $lte: monthEnd },
            status: 'completed',
          },
        },
        {
          $group: {
            _id: null,
            revenue: { $sum: '$grandTotal' },
            cost: { $sum: '$totalCost' },
            profit: { $sum: '$totalProfit' },
            count: { $sum: 1 },
          },
        },
      ]),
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

    const todaySales = todaySalesAgg[0] || {
      revenue: 0,
      cost: 0,
      profit: 0,
      paid: 0,
      remaining: 0,
      count: 0,
    };
    const todayPurchases = todayPurchasesAgg[0] || { total: 0, paid: 0, remaining: 0, count: 0 };
    const todayExpenses = todayExpensesAgg[0] || { total: 0, count: 0 };
    const monthSales = monthSalesAgg[0] || { revenue: 0, cost: 0, profit: 0, count: 0 };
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

const getTodaySales = async (req, res) => {
  try {
    const start = startOfDay();
    const end = endOfDay();

    const result = await Sale.aggregate([
      {
        $match: { owner: req.user._id, createdAt: { $gte: start, $lte: end }, status: 'completed' },
      },
      {
        $group: {
          _id: null,
          revenue: { $sum: '$grandTotal' },
          cost: { $sum: '$totalCost' },
          profit: { $sum: '$totalProfit' },
          paid: { $sum: '$paidAmount' },
          remaining: { $sum: '$remainingAmount' },
          count: { $sum: 1 },
        },
      },
    ]);

    return res.json(
      result[0] || { revenue: 0, cost: 0, profit: 0, paid: 0, remaining: 0, count: 0 }
    );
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

const getTodayProfit = async (req, res) => {
  try {
    const start = startOfDay();
    const end = endOfDay();

    const [salesAgg, expensesAgg] = await Promise.all([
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
            _id: null,
            revenue: { $sum: '$grandTotal' },
            cost: { $sum: '$totalCost' },
            grossProfit: { $sum: '$totalProfit' },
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
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
    ]);

    const sales = salesAgg[0] || { revenue: 0, cost: 0, grossProfit: 0 };
    const expenses = expensesAgg[0]?.total || 0;

    return res.json({
      revenue: sales.revenue,
      cogs: sales.cost,
      grossProfit: sales.grossProfit,
      expenses,
      netProfit: sales.grossProfit - expenses,
      grossMargin:
        sales.revenue > 0 ? Number(((sales.grossProfit / sales.revenue) * 100).toFixed(2)) : 0,
      netMargin:
        sales.revenue > 0
          ? Number((((sales.grossProfit - expenses) / sales.revenue) * 100).toFixed(2))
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
    const { limit = 10 } = req.query;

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
    const { limit = 10 } = req.query;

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
    const { limit = 10 } = req.query;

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

    const data = await Sale.aggregate([
      {
        $match: { owner: req.user._id, createdAt: { $gte: start, $lte: end }, status: 'completed' },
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
      {
        $project: {
          _id: 0,
          label:
            period === '12m'
              ? {
                  $concat: [
                    { $toString: '$_id.year' },
                    '-',
                    {
                      $cond: [
                        { $lt: ['$_id.month', 10] },
                        { $concat: ['0', { $toString: '$_id.month' }] },
                        { $toString: '$_id.month' },
                      ],
                    },
                  ],
                }
              : {
                  $dateToString: {
                    format: '%Y-%m-%d',
                    date: {
                      $dateFromParts: {
                        year: '$_id.year',
                        month: '$_id.month',
                        day: '$_id.day',
                      },
                    },
                  },
                },
          revenue: 1,
          profit: 1,
          count: 1,
        },
      },
    ]);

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

    const salesData = await Sale.aggregate([
      {
        $match: { owner: req.user._id, createdAt: { $gte: start, $lte: end }, status: 'completed' },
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
    ]);

    const expenseData = await Expense.aggregate([
      {
        $match: { owner: req.user._id, expenseDate: { $gte: start, $lte: end }, status: 'active' },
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
      const expenses = expenseMap[key] || 0;
      const netProfit = row.grossProfit - expenses;

      const label =
        period === '12m'
          ? `${row._id.year}-${String(row._id.month).padStart(2, '0')}`
          : `${row._id.year}-${String(row._id.month).padStart(2, '0')}-${String(
              row._id.day
            ).padStart(2, '0')}`;

      return {
        label,
        revenue: row.revenue,
        cogs: row.cogs,
        grossProfit: row.grossProfit,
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
