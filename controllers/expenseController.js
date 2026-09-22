const mongoose = require('mongoose');

const Expense = require('../models/Expense');
const ExpenseCategory = require('../models/ExpenseCategory');
const getNextExpenseNumber = require('../utils/getNextExpenseNumber');

// 🔧 FIX: helper to safely cast IDs, avoiding aggregate $match failures
const toObjectId = id => {
  if (!id) return null;
  if (id instanceof mongoose.Types.ObjectId) return id;
  try {
    return new mongoose.Types.ObjectId(String(id));
  } catch {
    return null;
  }
};

// 🔧 FIX: parse date-only strings as LOCAL time (fixes your 5-hour issue)
const parseLocalDate = value => {
  if (!value) return null;
  if (value instanceof Date) return value;
  const str = String(value).trim();

  // "YYYY-MM-DD" → local midnight
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (m) {
    const [, y, mo, d] = m;
    return new Date(Number(y), Number(mo) - 1, Number(d), 0, 0, 0, 0);
  }
  // ISO with Z or offset → respect as-is
  return new Date(str);
};

// 🔧 FIX: for `to` filter, include the entire local day
const parseLocalDateEnd = value => {
  if (!value) return null;
  const str = String(value).trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (m) {
    const [, y, mo, d] = m;
    return new Date(Number(y), Number(mo) - 1, Number(d), 23, 59, 59, 999);
  }
  return parseLocalDate(str);
};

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

    const cat = await ExpenseCategory.findOne({
      _id: category,
      owner: req.user._id,
    });
    if (!cat) {
      return res.status(404).json({ message: 'Expense category not found' });
    }

    const expenseNumber = await getNextExpenseNumber(req.user._id);

    const expense = await Expense.create({
      owner: req.user._id,
      expenseNumber,
      category: cat._id,
      categoryName: cat.name,
      amount,
      paymentMethod,
      expenseDate: expenseDate ? parseLocalDate(expenseDate) : new Date(), // 🔧 FIX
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

    // 🔧 FIX: build a "find" query (strings ok, Mongoose casts) …
    const findQuery = { owner: req.user._id };
    // 🔧 FIX: … and a separate aggregate match (must have real ObjectIds)
    const aggMatch = { owner: toObjectId(req.user._id) };

    if (search) {
      const searchOr = [
        { description: { $regex: search, $options: 'i' } },
        { reference: { $regex: search, $options: 'i' } },
        { categoryName: { $regex: search, $options: 'i' } },
      ];
      findQuery.$or = searchOr;
      aggMatch.$or = searchOr;
    }

    if (category) {
      const catId = toObjectId(category);
      if (!catId) {
        return res.status(400).json({ message: 'Invalid category id' });
      }
      findQuery.category = catId;
      aggMatch.category = catId; // 🔧 FIX: real ObjectId for aggregate
    }

    if (paymentMethod) {
      findQuery.paymentMethod = paymentMethod;
      aggMatch.paymentMethod = paymentMethod;
    }
    if (status) {
      findQuery.status = status;
      aggMatch.status = status;
    }

    if (minAmount || maxAmount) {
      findQuery.amount = {};
      aggMatch.amount = {};
      if (minAmount) {
        const min = Number(minAmount);
        findQuery.amount.$gte = min;
        aggMatch.amount.$gte = min;
      }
      if (maxAmount) {
        const max = Number(maxAmount);
        findQuery.amount.$lte = max;
        aggMatch.amount.$lte = max;
      }
    }

    if (from || to) {
      findQuery.expenseDate = {};
      aggMatch.expenseDate = {};
      if (from) {
        const f = parseLocalDate(from); // 🔧 FIX: local time
        findQuery.expenseDate.$gte = f;
        aggMatch.expenseDate.$gte = f;
      }
      if (to) {
        const t = parseLocalDateEnd(to); // 🔧 FIX: end of local day
        findQuery.expenseDate.$lte = t;
        aggMatch.expenseDate.$lte = t;
      }
    }

    const sortBy = sort ? sort.split(',').join(' ') : '-expenseDate';

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const [expenses, total, totalAmount] = await Promise.all([
      Expense.find(findQuery)
        .populate('category', 'name')
        .populate('createdBy', 'username email')
        .sort(sortBy)
        .skip(skip)
        .limit(limitNum),
      Expense.countDocuments(findQuery),
      Expense.aggregate([
        { $match: aggMatch }, // 🔧 FIX: now uses real ObjectIds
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

const getExpense = async (req, res) => {
  try {
    const expense = await Expense.findOne({
      _id: req.params.id,
      owner: req.user._id,
    })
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

const searchExpenses = async (req, res) => {
  try {
    const { q } = req.query;

    if (!q) {
      return res.status(400).json({ message: "Search query 'q' is required" });
    }

    const expenses = await Expense.find({
      owner: req.user._id,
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

const updateExpense = async (req, res) => {
  try {
    const { category, amount, paymentMethod, expenseDate, reference, description, notes } =
      req.body;

    const updateData = {};
    if (amount !== undefined) updateData.amount = amount;
    if (paymentMethod !== undefined) updateData.paymentMethod = paymentMethod;
    if (expenseDate !== undefined) updateData.expenseDate = parseLocalDate(expenseDate); // 🔧 FIX
    if (reference !== undefined) updateData.reference = reference;
    if (description !== undefined) updateData.description = description;
    if (notes !== undefined) updateData.notes = notes;

    if (category !== undefined) {
      const cat = await ExpenseCategory.findOne({
        _id: category,
        owner: req.user._id,
      });
      if (!cat) {
        return res.status(404).json({ message: 'Expense category not found' });
      }
      updateData.category = cat._id;
      updateData.categoryName = cat.name;
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ message: 'No fields to update' });
    }

    const expense = await Expense.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      updateData,
      { new: true, runValidators: true }
    );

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

const deleteExpense = async (req, res) => {
  try {
    const expense = await Expense.findOneAndDelete({
      _id: req.params.id,
      owner: req.user._id,
    });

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

const cancelExpense = async (req, res) => {
  try {
    const expense = await Expense.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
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

const getExpenseStats = async (req, res) => {
  try {
    const { from, to, category, status = 'active' } = req.query;

    // 🔧 FIX: real ObjectIds for aggregate
    const match = {
      owner: toObjectId(req.user._id),
      status,
    };

    if (category) {
      const catId = toObjectId(category);
      if (!catId) {
        return res.status(400).json({ message: 'Invalid category id' });
      }
      match.category = catId;
    }

    if (from || to) {
      match.expenseDate = {};
      if (from) match.expenseDate.$gte = parseLocalDate(from); // 🔧 FIX
      if (to) match.expenseDate.$lte = parseLocalDateEnd(to); // 🔧 FIX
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
