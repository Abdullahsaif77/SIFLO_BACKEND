const ExpenseCategory = require('../models/ExpenseCategory');

// ─────────────────────────────────────────────
// CREATE CATEGORY
// ─────────────────────────────────────────────
const createExpenseCategory = async (req, res) => {
  try {
    const { name, description } = req.body;

    if (!name) {
      return res.status(400).json({ message: 'Name is required' });
    }

    const existing = await ExpenseCategory.findOne({ name });
    if (existing) {
      return res.status(409).json({ message: 'Category already exists' });
    }

    const category = await ExpenseCategory.create({ name, description });

    return res.status(201).json({
      message: 'Category created successfully',
      category,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Category name already exists' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// LIST CATEGORIES
// ─────────────────────────────────────────────
const getExpenseCategories = async (req, res) => {
  try {
    const { search, status, sort, page = 1, limit = 50 } = req.query;

    const query = {};

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }

    if (status) query.status = status;

    const sortBy = sort ? sort.split(',').join(' ') : '-createdAt';

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const [categories, total] = await Promise.all([
      ExpenseCategory.find(query).sort(sortBy).skip(skip).limit(limitNum),
      ExpenseCategory.countDocuments(query),
    ]);

    return res.json({
      message: 'Categories fetched successfully',
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      count: categories.length,
      categories,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// GET SINGLE CATEGORY
// ─────────────────────────────────────────────
const getExpenseCategory = async (req, res) => {
  try {
    const category = await ExpenseCategory.findById(req.params.id);

    if (!category) {
      return res.status(404).json({ message: 'Category not found' });
    }

    return res.json({ category });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid category ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// UPDATE CATEGORY
// ─────────────────────────────────────────────
const updateExpenseCategory = async (req, res) => {
  try {
    const { name, description } = req.body;

    const updateData = {};
    if (name !== undefined) updateData.name = name;
    if (description !== undefined) updateData.description = description;

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ message: 'No fields to update' });
    }

    const category = await ExpenseCategory.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true,
    });

    if (!category) {
      return res.status(404).json({ message: 'Category not found' });
    }

    return res.json({
      message: 'Category updated successfully',
      category,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Category name already exists' });
    }
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid category ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// DELETE CATEGORY (hard)
// ─────────────────────────────────────────────
const deleteExpenseCategory = async (req, res) => {
  try {
    const category = await ExpenseCategory.findByIdAndDelete(req.params.id);

    if (!category) {
      return res.status(404).json({ message: 'Category not found' });
    }

    return res.json({
      message: 'Category deleted successfully',
      category,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid category ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// DEACTIVATE CATEGORY (soft)
// ─────────────────────────────────────────────
const deactivateExpenseCategory = async (req, res) => {
  try {
    const category = await ExpenseCategory.findByIdAndUpdate(
      req.params.id,
      { status: 'inactive' },
      { new: true }
    );

    if (!category) {
      return res.status(404).json({ message: 'Category not found' });
    }

    return res.json({
      message: 'Category deactivated successfully',
      category,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid category ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const activateExpenseCategory = async (req, res) => {
  try {
    const category = await ExpenseCategory.findByIdAndUpdate(
      req.params.id,
      { status: 'active' },
      { new: true }
    );

    if (!category) {
      return res.status(404).json({ message: 'Category not found' });
    }

    return res.json({
      message: 'Category activated successfully',
      category,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid category ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createExpenseCategory,
  getExpenseCategories,
  getExpenseCategory,
  updateExpenseCategory,
  deleteExpenseCategory,
  deactivateExpenseCategory,
  activateExpenseCategory,
};
