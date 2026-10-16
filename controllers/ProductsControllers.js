const mongoose = require('mongoose');

const Category = require('../models/Category');
const Inventory = require('../models/Inventory');
const Product = require('../models/products');

const createProduct = async (req, res) => {
  try {
    const {
      name,
      sku,
      category,
      brand,
      unit,
      purchasePrice,
      sellingPrice,
      wholesalePrice,
      currentStock,
      minimumStockLevel,
      status,
    } = req.body;

    if (!name || !sku || !category) {
      return res.status(400).json({ message: 'name, sku and category are required' });
    }

    let categoryDoc = null;
    if (mongoose.Types.ObjectId.isValid(category)) {
      categoryDoc = await Category.findOne({
        _id: category,
        owner: req.user._id,
      });
    } else {
      categoryDoc = await Category.findOne({
        owner: req.user._id,
        name: { $regex: `^${category.trim()}$`, $options: 'i' },
      });
    }

    if (!categoryDoc) {
      return res.status(400).json({ message: 'Invalid or unknown category' });
    }

    const existing = await Product.findOne({
      owner: req.user._id,
      sku: sku.toUpperCase(),
    });
    if (existing) {
      return res.status(409).json({ message: 'SKU already exists' });
    }

    const product = await Product.create({
      owner: req.user._id,
      name,
      sku,
      category: categoryDoc._id,
      brand,
      unit,
      purchasePrice,
      sellingPrice,
      wholesalePrice,
      currentStock,
      minimumStockLevel,
      status,
    });

    await product.populate('category', 'name description');

    return res.status(201).json({
      message: 'Product created successfully',
      product,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'SKU already exists' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const getProducts = async (req, res) => {
  try {
    const {
      search,
      category,
      brand,
      status,
      unit,
      minPrice,
      maxPrice,
      lowStock,
      sort,
      page = 1,
      limit = 100,
    } = req.query;

    const query = { owner: req.user._id };

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { sku: { $regex: search, $options: 'i' } },
        { brand: { $regex: search, $options: 'i' } },
      ];
    }

    if (category) {
      let categoryDoc = null;
      if (mongoose.Types.ObjectId.isValid(category)) {
        categoryDoc = await Category.findOne({
          _id: category,
          owner: req.user._id,
        }).select('_id');
      } else {
        categoryDoc = await Category.findOne({
          owner: req.user._id,
          name: { $regex: `^${category.trim()}$`, $options: 'i' },
        }).select('_id');
      }

      if (!categoryDoc) {
        return res.json({
          message: 'Products fetched successfully',
          total: 0,
          page: Math.max(1, Number(page)),
          limit: Math.max(1, Number(limit)),
          totalPages: 0,
          count: 0,
          products: [],
        });
      }

      query.category = categoryDoc._id;
    }

    if (brand) query.brand = brand;
    if (status) query.status = status;
    if (unit) query.unit = unit;

    if (minPrice || maxPrice) {
      query.sellingPrice = {};
      if (minPrice) query.sellingPrice.$gte = Number(minPrice);
      if (maxPrice) query.sellingPrice.$lte = Number(maxPrice);
    }

    if (lowStock === 'true') {
      query.$expr = { $lte: ['$currentStock', '$minimumStockLevel'] };
    }

    const sortBy = sort ? sort.split(',').join(' ') : '-createdAt';

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const [products, total] = await Promise.all([
      Product.find(query)
        .populate('category', 'name description')
        .sort(sortBy)
        .skip(skip)
        .limit(limitNum),
      Product.countDocuments(query),
    ]);

    return res.json({
      message: 'Products fetched successfully',
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      count: products.length,
      products,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getProduct = async (req, res) => {
  try {
    const product = await Product.findOne({
      _id: req.params.id,
      owner: req.user._id,
    }).populate('category', 'name description');

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    return res.json({ product });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid product ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const updateProduct = async (req, res) => {
  try {
    const updateData = { ...req.body };

    if (updateData.sku) {
      updateData.sku = updateData.sku.toUpperCase();

      const duplicate = await Product.findOne({
        owner: req.user._id,
        sku: updateData.sku,
        _id: { $ne: req.params.id },
      });

      if (duplicate) {
        return res.status(409).json({ message: 'SKU already in use' });
      }
    }

    if (updateData.category) {
      let categoryDoc = null;
      if (mongoose.Types.ObjectId.isValid(updateData.category)) {
        categoryDoc = await Category.findOne({
          _id: updateData.category,
          owner: req.user._id,
        }).select('_id');
      } else {
        categoryDoc = await Category.findOne({
          owner: req.user._id,
          name: {
            $regex: `^${updateData.category.trim()}$`,
            $options: 'i',
          },
        }).select('_id');
      }

      if (!categoryDoc) {
        return res.status(400).json({ message: 'Invalid or unknown category' });
      }

      updateData.category = categoryDoc._id;
    }

    const product = await Product.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      updateData,
      { new: true, runValidators: true }
    ).populate('category', 'name description');
    await Inventory.findOneAndUpdate(
      { product: product._id },
      { $set: { minimumStockLevel: updateData.minimumStockLevel } },
      { new: true }
    );

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    return res.json({
      message: 'Product updated successfully',
      product,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'SKU already in use' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const deleteProduct = async (req, res) => {
  try {
    const product = await Product.findOneAndDelete({
      _id: req.params.id,
      owner: req.user._id,
    });

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    return res.json({ message: 'Product deleted successfully' });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const deactivateProduct = async (req, res) => {
  try {
    const product = await Product.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      { status: 'inactive' },
      { new: true }
    ).populate('category', 'name description');

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    return res.json({
      message: 'Product deactivated successfully',
      product,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const activateProduct = async (req, res) => {
  try {
    const product = await Product.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      { status: 'active' },
      { new: true }
    ).populate('category', 'name description');

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    return res.json({
      message: 'Product activated successfully',
      product,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const searchProducts = async (req, res) => {
  try {
    const { q } = req.query;

    if (!q) {
      return res.status(400).json({ message: "Search query 'q' is required" });
    }

    const products = await Product.find({
      owner: req.user._id,
      $or: [
        { name: { $regex: q, $options: 'i' } },
        { sku: { $regex: q, $options: 'i' } },
        { brand: { $regex: q, $options: 'i' } },
      ],
    })
      .populate('category', 'name description')
      .limit(20);

    return res.json({
      count: products.length,
      products,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createProduct,
  getProducts,
  getProduct,
  updateProduct,
  deleteProduct,
  deactivateProduct,
  activateProduct,
  searchProducts,
};
