const Expense = require('../models/Expense');
const ExpenseCategory = require('../models/ExpenseCategory');
const getNextExpenseNumber = require('../utils/getNextExpenseNumber');

// ─────────────────────────────────────────────
// CREATE EXPENSE
// ─────────────────────────────────────────────
const createExpense = async (req, res) => {
  try {
    const {
      category,
      amount,
      paymentMethod = 'cash',
      expenseDate,
      reference = '',
      description = '',
      notes = '',
    } = req.body;

    if (!category || !amount) {
      return res.status(400).json({ message: 'category and amount are required' });
    }

    if (amount <= 0) {
      return res.status(400).json({ message: 'Amount must be positive' });
    }

    const cat = await ExpenseCategory.findById(category);
    if (!cat) {
      return res.status(404).json({ message: 'Expense category not found' });
    }

    const expenseNumber = await getNextExpenseNumber(req.user._id);

    const expense = await Expense.create({
      expenseNumber,
      category: cat._id,
      categoryName: cat.name,
      amount,
      paymentMethod,
      expenseDate: expenseDate ? new Date(expenseDate) : new Date(),
      reference,
      description,
      notes,
      createdBy: req.user ? req.user._id : null,
    });

    return res.status(201).json({
      message: 'Expense created successfully',
      expense,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Expense number conflict, try again' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// LIST / FILTER / SEARCH / PAGINATE
// GET /api/expenses?search=electric&category=id&paymentMethod=bank&from=...&to=...&page=1&limit=10
// ─────────────────────────────────────────────
const getExpenses = async (req, res) => {
  try {
    const {
      search,
      category,
      paymentMethod,
      status,
      from,
      to,
      minAmount,
      maxAmount,
      sort,
      page = 1,
      limit = 10,
    } = req.query;

    const query = {};

    if (search) {
      query.$or = [
        { description: { $regex: search, $options: 'i' } },
        { reference: { $regex: search, $options: 'i' } },
        { categoryName: { $regex: search, $options: 'i' } },
      ];
    }

    if (category) query.category = category;
    if (paymentMethod) query.paymentMethod = paymentMethod;
    if (status) query.status = status;

    if (minAmount || maxAmount) {
      query.amount = {};
      if (minAmount) query.amount.$gte = Number(minAmount);
      if (maxAmount) query.amount.$lte = Number(maxAmount);
    }

    if (from || to) {
      query.expenseDate = {};
      if (from) query.expenseDate.$gte = new Date(from);
      if (to) query.expenseDate.$lte = new Date(to);
    }

    const sortBy = sort ? sort.split(',').join(' ') : '-expenseDate';

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const [expenses, total, totalAmount] = await Promise.all([
      Expense.find(query)
        .populate('category', 'name')
        .populate('createdBy', 'username email')
        .sort(sortBy)
        .skip(skip)
        .limit(limitNum),
      Expense.countDocuments(query),
      Expense.aggregate([
        { $match: { ...query } },
        { $group: { _id: null, sum: { $sum: '$amount' } } },
      ]),
    ]);

    return res.json({
      message: 'Expenses fetched successfully',
      total,
      totalAmount: totalAmount[0] ? totalAmount[0].sum : 0,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      count: expenses.length,
      expenses,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// GET SINGLE EXPENSE
// ─────────────────────────────────────────────
const getExpense = async (req, res) => {
  try {
    const expense = await Expense.findById(req.params.id)
      .populate('category', 'name description')
      .populate('createdBy', 'username email');

    if (!expense) {
      return res.status(404).json({ message: 'Expense not found' });
    }

    return res.json({ expense });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid expense ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// SEARCH EXPENSES (quick)
// GET /api/expenses/search?q=electric
// ─────────────────────────────────────────────
const searchExpenses = async (req, res) => {
  try {
    const { q } = req.query;

    if (!q) {
      return res.status(400).json({ message: "Search query 'q' is required" });
    }

    const expenses = await Expense.find({
      $or: [
        { description: { $regex: q, $options: 'i' } },
        { reference: { $regex: q, $options: 'i' } },
        { expenseNumber: { $regex: q, $options: 'i' } },
        { categoryName: { $regex: q, $options: 'i' } },
      ],
    })
      .populate('category', 'name')
      .sort('-expenseDate')
      .limit(20);

    return res.json({
      count: expenses.length,
      expenses,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// UPDATE EXPENSE
// ─────────────────────────────────────────────
const updateExpense = async (req, res) => {
  try {
    const { category, amount, paymentMethod, expenseDate, reference, description, notes } =
      req.body;

    const updateData = {};
    if (amount !== undefined) updateData.amount = amount;
    if (paymentMethod !== undefined) updateData.paymentMethod = paymentMethod;
    if (expenseDate !== undefined) updateData.expenseDate = new Date(expenseDate);
    if (reference !== undefined) updateData.reference = reference;
    if (description !== undefined) updateData.description = description;
    if (notes !== undefined) updateData.notes = notes;

    if (category !== undefined) {
      const cat = await ExpenseCategory.findById(category);
      if (!cat) {
        return res.status(404).json({ message: 'Expense category not found' });
      }
      updateData.category = cat._id;
      updateData.categoryName = cat.name;
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ message: 'No fields to update' });
    }

    const expense = await Expense.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true,
    });

    if (!expense) {
      return res.status(404).json({ message: 'Expense not found' });
    }

    return res.json({
      message: 'Expense updated successfully',
      expense,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid expense ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// DELETE EXPENSE (hard)
// ─────────────────────────────────────────────
const deleteExpense = async (req, res) => {
  try {
    const expense = await Expense.findByIdAndDelete(req.params.id);

    if (!expense) {
      return res.status(404).json({ message: 'Expense not found' });
    }

    return res.json({
      message: 'Expense deleted successfully',
      expense,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid expense ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// CANCEL EXPENSE (soft)
// ─────────────────────────────────────────────
const cancelExpense = async (req, res) => {
  try {
    const expense = await Expense.findByIdAndUpdate(
      req.params.id,
      { status: 'cancelled' },
      { new: true }
    );

    if (!expense) {
      return res.status(404).json({ message: 'Expense not found' });
    }

    return res.json({
      message: 'Expense cancelled successfully',
      expense,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid expense ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// EXPENSE STATS (bonus)
// GET /api/expenses/stats?from=...&to=...
// ─────────────────────────────────────────────
const getExpenseStats = async (req, res) => {
  try {
    const { from, to } = req.query;

    const match = { status: 'active' };
    if (from || to) {
      match.expenseDate = {};
      if (from) match.expenseDate.$gte = new Date(from);
      if (to) match.expenseDate.$lte = new Date(to);
    }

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

    const overall = await Expense.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          total: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
    ]);

    return res.json({
      message: 'Expense stats',
      overall: overall[0] || { total: 0, count: 0 },
      byCategory,
      byMethod,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createExpense,
  getExpenses,
  getExpense,
  searchExpenses,
  updateExpense,
  deleteExpense,
  cancelExpense,
  getExpenseStats,
};
