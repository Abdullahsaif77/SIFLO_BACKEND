const Inventory = require("../models/Inventory")
const StockMovement = require("../models/StockMovement");
const Product = require("../models/products");

// ─────────────────────────────────────────────
// INITIALIZE INVENTORY FOR A PRODUCT
// ─────────────────────────────────────────────
const createInventory = async (req, res) => {
  try {
    const { product, currentStock, minimumStockLevel, maximumStockLevel, costPrice, location } = req.body;

    if (!product) {
      return res.status(400).json({ message: "Product is required" });
    }

    const productExists = await Product.findById(product);
    if (!productExists) {
      return res.status(404).json({ message: "Product not found" });
    }

    const existing = await Inventory.findOne({ product });
    if (existing) {
      return res.status(409).json({ message: "Inventory already exists for this product" });
    }

    const inventory = await Inventory.create({
      product,
      currentStock: currentStock || 0,
      minimumStockLevel: minimumStockLevel || 0,
      maximumStockLevel: maximumStockLevel || 0,
      costPrice: costPrice || productExists.purchasePrice || 0,
      location,
    });

    return res.status(201).json({
      message: "Inventory created successfully",
      inventory,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// STOCK INCREASE
// ─────────────────────────────────────────────
const increaseStock = async (req, res) => {
  try {
    const { product, quantity, reason, reference, location } = req.body;

    if (!product || !quantity) {
      return res.status(400).json({ message: "Product and quantity are required" });
    }

    if (quantity <= 0) {
      return res.status(400).json({ message: "Quantity must be positive" });
    }

    const inventory = await Inventory.findOne({ product });
    if (!inventory) {
      return res.status(404).json({ message: "Inventory not found for this product" });
    }

    const previousStock = inventory.currentStock;
    const newStock = previousStock + Number(quantity);

    inventory.currentStock = newStock;
    inventory.lastRestockedAt = new Date();
    inventory.lastMovementAt = new Date();
    await inventory.save();

    await StockMovement.create({
      product,
      type: "increase",
      quantity,
      previousStock,
      newStock,
      reason: reason || "restock",
      reference,
      performedBy: req.user ? req.user._id : null,
      location: location || inventory.location,
    });

    return res.json({
      message: "Stock increased successfully",
      previousStock,
      newStock,
      inventory,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// STOCK DECREASE
// ─────────────────────────────────────────────
const decreaseStock = async (req, res) => {
  try {
    const { product, quantity, reason, reference, location } = req.body;

    if (!product || !quantity) {
      return res.status(400).json({ message: "Product and quantity are required" });
    }

    if (quantity <= 0) {
      return res.status(400).json({ message: "Quantity must be positive" });
    }

    const inventory = await Inventory.findOne({ product });
    if (!inventory) {
      return res.status(404).json({ message: "Inventory not found for this product" });
    }

    const previousStock = inventory.currentStock;
    const newStock = previousStock - Number(quantity);

    if (newStock < 0) {
      return res.status(400).json({
        message: `Insufficient stock. Available: ${previousStock}`,
      });
    }

    inventory.currentStock = newStock;
    inventory.lastMovementAt = new Date();
    await inventory.save();

    await StockMovement.create({
      product,
      type: "decrease",
      quantity,
      previousStock,
      newStock,
      reason: reason || "sale",
      reference,
      performedBy: req.user ? req.user._id : null,
      location: location || inventory.location,
    });

    return res.json({
      message: "Stock decreased successfully",
      previousStock,
      newStock,
      inventory,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// STOCK ADJUSTMENT (set to exact value)
// ─────────────────────────────────────────────
const adjustStock = async (req, res) => {
  try {
    const { product, newStock, reason } = req.body;

    if (!product || newStock === undefined) {
      return res.status(400).json({ message: "Product and newStock are required" });
    }

    if (newStock < 0) {
      return res.status(400).json({ message: "Stock cannot be negative" });
    }

    const inventory = await Inventory.findOne({ product });
    if (!inventory) {
      return res.status(404).json({ message: "Inventory not found for this product" });
    }

    const previousStock = inventory.currentStock;
    const diff = Math.abs(newStock - previousStock);

    if (diff === 0) {
      return res.status(400).json({ message: "New stock is same as current stock" });
    }

    inventory.currentStock = newStock;
    inventory.lastMovementAt = new Date();
    await inventory.save();

    await StockMovement.create({
      product,
      type: "adjustment",
      quantity: diff,
      previousStock,
      newStock,
      reason: reason || "manual adjustment",
      performedBy: req.user ? req.user._id : null,
      location: inventory.location,
    });

    return res.json({
      message: "Stock adjusted successfully",
      previousStock,
      newStock,
      inventory,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// GET CURRENT STOCK (all products)
// ─────────────────────────────────────────────
const getInventories = async (req, res) => {
  try {
    const { search, status, page = 1, limit = 10 } = req.query;

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const [inventories, total] = await Promise.all([
      Inventory.find()
        .populate("product", "name sku sellingPrice purchasePrice status")
        .sort("-updatedAt")
        .skip(skip)
        .limit(limitNum),
      Inventory.countDocuments(),
    ]);

    let filtered = inventories;
    if (status) {
      filtered = inventories.filter((inv) => inv.stockStatus === status);
    }

    if (search) {
      const q = search.toLowerCase();
      filtered = filtered.filter((inv) =>
        inv.product &&
        (inv.product.name.toLowerCase().includes(q) ||
          inv.product.sku.toLowerCase().includes(q))
      );
    }

    return res.json({
      message: "Inventories fetched successfully",
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      count: filtered.length,
      inventories: filtered,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// GET SINGLE PRODUCT STOCK
// ─────────────────────────────────────────────
const getInventoryByProduct = async (req, res) => {
  try {
    const inventory = await Inventory.findOne({ product: req.params.productId })
      .populate("product", "name sku category brand sellingPrice");

    if (!inventory) {
      return res.status(404).json({ message: "Inventory not found" });
    }

    return res.json({ inventory });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// LOW-STOCK DETECTION
// ─────────────────────────────────────────────
const getLowStock = async (req, res) => {
  try {
    const inventories = await Inventory.find({
      $expr: { $lte: ["$currentStock", "$minimumStockLevel"] },
      currentStock: { $gt: 0 },
    }).populate("product", "name sku sellingPrice");

    return res.json({
      message: "Low-stock products fetched",
      count: inventories.length,
      inventories,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// OUT-OF-STOCK DETECTION
// ─────────────────────────────────────────────
const getOutOfStock = async (req, res) => {
  try {
    const inventories = await Inventory.find({ currentStock: 0 })
      .populate("product", "name sku sellingPrice");

    return res.json({
      message: "Out-of-stock products fetched",
      count: inventories.length,
      inventories,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// STOCK HISTORY (per product)
// ─────────────────────────────────────────────
const getStockHistory = async (req, res) => {
  try {
    const { productId } = req.params;
    const { type, page = 1, limit = 20 } = req.query;

    const query = { product: productId };
    if (type) query.type = type;

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const [movements, total] = await Promise.all([
      StockMovement.find(query)
        .populate("performedBy", "username email")
        .sort("-createdAt")
        .skip(skip)
        .limit(limitNum),
      StockMovement.countDocuments(query),
    ]);

    return res.json({
      message: "Stock history fetched",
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

// ─────────────────────────────────────────────
// TOTAL INVENTORY QUANTITY
// ─────────────────────────────────────────────
const getTotalQuantity = async (req, res) => {
  try {
    const result = await Inventory.aggregate([
      { $group: { _id: null, totalQuantity: { $sum: "$currentStock" } } },
    ]);

    const totalQuantity = result[0] ? result[0].totalQuantity : 0;

    return res.json({ totalQuantity });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// INVENTORY VALUATION
// ─────────────────────────────────────────────
const getInventoryValuation = async (req, res) => {
  try {
    const result = await Inventory.aggregate([
      {
        $group: {
          _id: null,
          totalValue: { $sum: { $multiply: ["$currentStock", "$costPrice"] } },
          totalItems: { $sum: 1 },
        },
      },
    ]);

    const valuation = result[0] || { totalValue: 0, totalItems: 0 };

    return res.json(valuation);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createInventory,
  increaseStock,
  decreaseStock,
  adjustStock,
  getInventories,
  getInventoryByProduct,
  getLowStock,
  getOutOfStock,
  getStockHistory,
  getTotalQuantity,
  getInventoryValuation,
};