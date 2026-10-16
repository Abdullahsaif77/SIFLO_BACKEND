const Category = require('../models/Category');

const createCategory = async (req, res) => {
  try {
    const { name, description } = req.body;

    if (!name) {
      return res.status(400).json({ message: 'Name is required' });
    }

    const existingCat = await Category.findOne({
      owner: req.user._id,
      name,
    });
    if (existingCat) {
      return res.status(400).json({ message: 'Category already exists' });
    }

    const newCategory = await Category.create({
      name,
      description,
      owner: req.user._id,
    });

    return res.status(201).json({
      message: 'Category created successfully',
      category: newCategory,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Category name already exists' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const getCategories = async (req, res) => {
  try {
    const { search, status, sort, page = 1, limit = 100 } = req.query;

    const query = { owner: req.user._id };

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }

    if (status) {
      query.status = status;
    }

    const sortBy = sort ? sort.split(',').join(' ') : '-createdAt';

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const [categories, total] = await Promise.all([
      Category.find(query).sort(sortBy).skip(skip).limit(limitNum),
      Category.countDocuments(query),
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

const getCategory = async (req, res) => {
  try {
    const category = await Category.findOne({
      _id: req.params.id,
      owner: req.user._id,
    });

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

const updateCategory = async (req, res) => {
  try {
    const categoryId = req.params.id;
    const { name, description } = req.body;

    const updateData = {};
    if (name !== undefined) updateData.name = name;
    if (description !== undefined) updateData.description = description;

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ message: 'No fields to update' });
    }

    const updatedCat = await Category.findOneAndUpdate(
      { _id: categoryId, owner: req.user._id },
      updateData,
      { new: true, runValidators: true }
    );

    if (!updatedCat) {
      return res.status(404).json({ message: 'Category not found' });
    }

    return res.json({
      message: 'Category updated successfully',
      category: updatedCat,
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

const deleteCategory = async (req, res) => {
  try {
    const deletedCat = await Category.findOneAndDelete({
      _id: req.params.id,
      owner: req.user._id,
    });

    if (!deletedCat) {
      return res.status(404).json({ message: 'Category not found' });
    }

    return res.json({
      message: 'Category deleted successfully',
      category: deletedCat,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid category ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const searchCategories = async (req, res) => {
  try {
    const { q } = req.query;

    if (!q) {
      return res.status(400).json({ message: "Search query 'q' is required" });
    }

    const categories = await Category.find({
      owner: req.user._id,
      $or: [{ name: { $regex: q, $options: 'i' } }, { description: { $regex: q, $options: 'i' } }],
    }).limit(20);

    return res.json({
      count: categories.length,
      categories,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createCategory,
  getCategories,
  getCategory,
  updateCategory,
  deleteCategory,
  searchCategories,
};
