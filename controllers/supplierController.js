const Supplier = require("../models/Supplier");
const SupplierLedger = require("../models/SupplierLedger");

// ─────────────────────────────────────────────
// CREATE SUPPLIER
// ─────────────────────────────────────────────
const createSupplier = async (req, res) => {
  try {
    const {
      name,
      phone,
      email,
      address,
      notes,
      company,
      taxNumber,
      openingBalance,
      creditLimit,
      supplierType,
    } = req.body;

    if (!name || !phone) {
      return res.status(400).json({ message: "Name and phone are required" });
    }

    const existingSupplier = await Supplier.findOne({ phone });
    if (existingSupplier) {
      return res
        .status(409)
        .json({ message: "Supplier with this phone already exists" });
    }

    const opening = Number(openingBalance) || 0;

    const supplier = await Supplier.create({
      name,
      phone,
      email,
      address,
      notes,
      company,
      taxNumber,
      openingBalance: opening,
      currentBalance: opening,
      creditLimit,
      supplierType,
    });

    if (opening !== 0) {
      await SupplierLedger.create({
        supplier: supplier._id,
        type: "opening",
        debit: opening < 0 ? Math.abs(opening) : 0,
        credit: opening > 0 ? opening : 0,
        balanceAfter: opening,
        description: "Opening balance",
        performedBy: req.user ? req.user._id : null,
      });
    }

    return res.status(201).json({
      message: "Supplier created successfully",
      supplier,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "Supplier already exists" });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// GET SUPPLIERS (list + filter + sort + paginate)
// ─────────────────────────────────────────────
const getSuppliers = async (req, res) => {
  try {
    const {
      search,
      status,
      supplierType,
      sort,
      page = 1,
      limit = 10,
    } = req.query;

    const query = {};

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: "i" } },
        { phone: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
        { company: { $regex: search, $options: "i" } },
      ];
    }

    if (status) query.status = status;
    if (supplierType) query.supplierType = supplierType;

    const sortBy = sort ? sort.split(",").join(" ") : "-createdAt";

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const [suppliers, total] = await Promise.all([
      Supplier.find(query).sort(sortBy).skip(skip).limit(limitNum),
      Supplier.countDocuments(query),
    ]);

    return res.json({
      message: "Suppliers fetched successfully",
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      count: suppliers.length,
      suppliers,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// GET SINGLE SUPPLIER
// ─────────────────────────────────────────────
const getSupplier = async (req, res) => {
  try {
    const supplier = await Supplier.findById(req.params.id);

    if (!supplier) {
      return res.status(404).json({ message: "Supplier not found" });
    }

    return res.json({ supplier });
  } catch (error) {
    if (error.kind === "ObjectId") {
      return res.status(400).json({ message: "Invalid supplier ID" });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// UPDATE SUPPLIER
// ─────────────────────────────────────────────
const updateSupplier = async (req, res) => {
  try {
    const {
      name,
      phone,
      email,
      address,
      notes,
      company,
      taxNumber,
      creditLimit,
      supplierType,
      openingBalance,
    } = req.body;

    const updateData = {};
    if (name !== undefined) updateData.name = name;
    if (phone !== undefined) updateData.phone = phone;
    if (email !== undefined) updateData.email = email;
    if (address !== undefined) updateData.address = address;
    if (notes !== undefined) updateData.notes = notes;
    if (company !== undefined) updateData.company = company;
    if (taxNumber !== undefined) updateData.taxNumber = taxNumber;
    if (creditLimit !== undefined) updateData.creditLimit = creditLimit;
    if (supplierType !== undefined) updateData.supplierType = supplierType;
    if (openingBalance !== undefined) updateData.openingBalance = openingBalance;

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ message: "No fields to update" });
    }

    const updatedSupplier = await Supplier.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    );

    if (!updatedSupplier) {
      return res.status(404).json({ message: "Supplier not found" });
    }

    return res.json({
      message: "Supplier updated successfully",
      supplier: updatedSupplier,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "Phone number already in use" });
    }
    if (error.kind === "ObjectId") {
      return res.status(400).json({ message: "Invalid supplier ID" });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// DELETE SUPPLIER (hard delete)
// ─────────────────────────────────────────────
const deleteSupplier = async (req, res) => {
  try {
    const deletedSupplier = await Supplier.findByIdAndDelete(req.params.id);

    if (!deletedSupplier) {
      return res.status(404).json({ message: "Supplier not found" });
    }

    return res.json({
      message: "Supplier deleted successfully",
      supplier: deletedSupplier,
    });
  } catch (error) {
    if (error.kind === "ObjectId") {
      return res.status(400).json({ message: "Invalid supplier ID" });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// DEACTIVATE SUPPLIER (soft delete)
// ─────────────────────────────────────────────
const deactivateSupplier = async (req, res) => {
  try {
    const supplier = await Supplier.findByIdAndUpdate(
      req.params.id,
      { status: "inactive" },
      { new: true }
    );

    if (!supplier) {
      return res.status(404).json({ message: "Supplier not found" });
    }

    return res.json({
      message: "Supplier deactivated successfully",
      supplier,
    });
  } catch (error) {
    if (error.kind === "ObjectId") {
      return res.status(400).json({ message: "Invalid supplier ID" });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// SEARCH SUPPLIERS
// ─────────────────────────────────────────────
const searchSuppliers = async (req, res) => {
  try {
    const { q } = req.query;

    if (!q) {
      return res.status(400).json({ message: "Search query 'q' is required" });
    }

    const suppliers = await Supplier.find({
      $or: [
        { name: { $regex: q, $options: "i" } },
        { phone: { $regex: q, $options: "i" } },
        { email: { $regex: q, $options: "i" } },
        { company: { $regex: q, $options: "i" } },
      ],
    }).limit(20);

    return res.json({
      count: suppliers.length,
      suppliers,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// PURCHASE HISTORY
// ─────────────────────────────────────────────
const getPurchaseHistory = async (req, res) => {
  try {
    const { supplierId } = req.params;
    const { page = 1, limit = 20 } = req.query;

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const query = { supplier: supplierId, type: "purchase" };

    const [purchases, total] = await Promise.all([
      SupplierLedger.find(query)
        .sort("-transactionDate")
        .skip(skip)
        .limit(limitNum),
      SupplierLedger.countDocuments(query),
    ]);

    return res.json({
      message: "Purchase history fetched",
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      count: purchases.length,
      purchases,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// PAYMENTS MADE
// ─────────────────────────────────────────────
const getPayments = async (req, res) => {
  try {
    const { supplierId } = req.params;
    const { page = 1, limit = 20 } = req.query;

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const query = { supplier: supplierId, type: "payment" };

    const [payments, total] = await Promise.all([
      SupplierLedger.find(query)
        .sort("-transactionDate")
        .skip(skip)
        .limit(limitNum),
      SupplierLedger.countDocuments(query),
    ]);

    return res.json({
      message: "Payments fetched",
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      count: payments.length,
      payments,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// RETURNS TO SUPPLIER
// ─────────────────────────────────────────────
const getReturns = async (req, res) => {
  try {
    const { supplierId } = req.params;
    const { page = 1, limit = 20 } = req.query;

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const query = { supplier: supplierId, type: "return" };

    const [returns, total] = await Promise.all([
      SupplierLedger.find(query)
        .sort("-transactionDate")
        .skip(skip)
        .limit(limitNum),
      SupplierLedger.countDocuments(query),
    ]);

    return res.json({
      message: "Returns fetched",
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      count: returns.length,
      returns,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// OUTSTANDING BALANCE
// ─────────────────────────────────────────────
const getOutstandingBalance = async (req, res) => {
  try {
    const supplier = await Supplier.findById(req.params.supplierId);

    if (!supplier) {
      return res.status(404).json({ message: "Supplier not found" });
    }

    return res.json({
      supplier: supplier._id,
      name: supplier.name,
      currentBalance: supplier.currentBalance,
      outstandingPayable: supplier.outstandingPayable,
      advancePaid: supplier.advancePaid,
      creditLimit: supplier.creditLimit,
      isOverCreditLimit: supplier.isOverCreditLimit,
    });
  } catch (error) {
    if (error.kind === "ObjectId") {
      return res.status(400).json({ message: "Invalid supplier ID" });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// SUPPLIER STATEMENT (by date range)
// GET /api/suppliers/:supplierId/statement?from=2025-09-01&to=2025-09-30
// ─────────────────────────────────────────────
const getStatement = async (req, res) => {
  try {
    const { supplierId } = req.params;
    const { from, to } = req.query;

    const supplier = await Supplier.findById(supplierId);
    if (!supplier) {
      return res.status(404).json({ message: "Supplier not found" });
    }

    const query = { supplier: supplierId };

    if (from || to) {
      query.transactionDate = {};
      if (from) query.transactionDate.$gte = new Date(from);
      if (to) query.transactionDate.$lte = new Date(to);
    }

    const entries = await SupplierLedger.find(query)
      .sort({ transactionDate: 1 })
      .populate("performedBy", "username email");

    const totalDebit = entries.reduce((sum, e) => sum + e.debit, 0);
    const totalCredit = entries.reduce((sum, e) => sum + e.credit, 0);

    return res.json({
      message: "Supplier statement fetched",
      supplier: {
        id: supplier._id,
        name: supplier.name,
        phone: supplier.phone,
      },
      from: from || null,
      to: to || null,
      openingBalance: supplier.openingBalance,
      currentBalance: supplier.currentBalance,
      totalDebit,
      totalCredit,
      count: entries.length,
      entries,
    });
  } catch (error) {
    if (error.kind === "ObjectId") {
      return res.status(400).json({ message: "Invalid supplier ID" });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// SUPPLIER LEDGER (all entries, paginated)
// ─────────────────────────────────────────────
const getLedger = async (req, res) => {
  try {
    const { supplierId } = req.params;
    const { type, page = 1, limit = 30 } = req.query;

    const query = { supplier: supplierId };
    if (type) query.type = type;

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const [entries, total] = await Promise.all([
      SupplierLedger.find(query)
        .sort("-transactionDate")
        .skip(skip)
        .limit(limitNum)
        .populate("performedBy", "username email"),
      SupplierLedger.countDocuments(query),
    ]);

    return res.json({
      message: "Supplier ledger fetched",
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      count: entries.length,
      entries,
    });
  } catch (error) {
    if (error.kind === "ObjectId") {
      return res.status(400).json({ message: "Invalid supplier ID" });
    }
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createSupplier,
  getSuppliers,
  getSupplier,
  updateSupplier,
  deleteSupplier,
  deactivateSupplier,
  searchSuppliers,
  getPurchaseHistory,
  getPayments,
  getReturns,
  getOutstandingBalance,
  getStatement,
  getLedger,
};