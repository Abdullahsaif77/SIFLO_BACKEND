const Product = require("../models/products")

// CREATE PRODUCT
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
      minimumStockLevel,
      currentStock,
      status,
    } = req.body;

    if (!name || !sku || !category) {
      return res
        .status(400)
        .json({ message: "name, sku and category are required" });
    }

    // Duplicate SKU check
    const existing = await Product.findOne({ sku: sku.toUpperCase() });
    if (existing) {
      return res.status(409).json({ message: "SKU already exists" });
    }

    const product = await Product.create({
      name,
      sku,
      category,
      brand,
      unit,
      purchasePrice,
      sellingPrice,
      wholesalePrice,
      minimumStockLevel,
      currentStock,
      status,
    });

    return res.status(201).json({
      message: "Product created successfully",
      product,
    });
  } catch (error) {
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
      limit = 10,
    } = req.query;

    const query = {};

    // 🔍 Text search — matches name, sku, brand
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: "i" } },
        { sku: { $regex: search, $options: "i" } },
        { brand: { $regex: search, $options: "i" } },
      ];
    }

    // 🎯 Filters
    if (category) query.category = category;
    if (brand) query.brand = brand;
    if (status) query.status = status;
    if (unit) query.unit = unit;

    // 💰 Price range (on sellingPrice)
    if (minPrice || maxPrice) {
      query.sellingPrice = {};
      if (minPrice) query.sellingPrice.$gte = Number(minPrice);
      if (maxPrice) query.sellingPrice.$lte = Number(maxPrice);
    }

    // ⚠️ Low stock filter — currentStock <= minimumStockLevel
    if (lowStock === "true") {
      query.$expr = { $lte: ["$currentStock", "$minimumStockLevel"] };
    }

    // 2. Sorting — default: newest first
    const sortBy = sort ? sort.split(",").join(" ") : "-createdAt";

    // 3. Pagination
    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    // 4. Execute
    const [products, total] = await Promise.all([
      Product.find(query).sort(sortBy).skip(skip).limit(limitNum),
      Product.countDocuments(query),
    ]);

    return res.json({
      message: "Products fetched successfully",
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
    const product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    return res.json({ product });
  } catch (error) {
    // Invalid ObjectId
    if (error.kind === "ObjectId") {
      return res.status(400).json({ message: "Invalid product ID" });
    }
    return res.status(500).json({ message: error.message });
  }
};

const updateProduct = async (req, res) => {
  try {
    // Prevent SKU change if user didn't explicitly send it
    if (req.body.sku) {
      req.body.sku = req.body.sku.toUpperCase();

      const duplicate = await Product.findOne({
        sku: req.body.sku,
        _id: { $ne: req.params.id },
      });

      if (duplicate) {
        return res.status(409).json({ message: "SKU already in use" });
      }
    }

    const product = await Product.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    return res.json({
      message: "Product updated successfully",
      product,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const deleteProduct = async (req, res) => {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    return res.json({ message: "Product deleted successfully" });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const deactivateProduct = async (req, res) => {
  try {
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      { status: "inactive" },
      { new: true }
    );

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    return res.json({
      message: "Product deactivated successfully",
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
      $or: [
        { name: { $regex: q, $options: "i" } },
        { sku: { $regex: q, $options: "i" } },
        { brand: { $regex: q, $options: "i" } },
        { category: { $regex: q, $options: "i" } },
      ],
    }).limit(20);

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
  searchProducts,
};