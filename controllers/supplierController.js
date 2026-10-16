const CashSession = require('../models/CashSession');
const CashTransaction = require('../models/CashTransaction');
const Supplier = require('../models/Supplier');
const SupplierLedger = require('../models/SupplierLedger');
const getNextPaymentNumber = require('../utils/getNextPaymentNumber');

// ================================================================
// NORMALIZER — one place, one convention, applied everywhere.
//
// Convention (matches the mobile app):
//   • direction: 'debit'  ⇒ this entry INCREASED what we owe the supplier
//                          (purchases, opening balance > 0, undo-payment)
//                          → app renders RED +Rs X
//   • direction: 'credit' ⇒ this entry DECREASED what we owe the supplier
//                          (payments, returns, opening balance < 0)
//                          → app renders GREEN −Rs X
//
// Raw SupplierLedger stores both `debit` and `credit` fields (double-entry).
// The net effect on `currentBalance` is: `credit - debit`.
// A purchase writes credit=grandTotal, debit=paidAmount → net = unpaid amount
// A payment writes debit=amount, credit=0            → net = -amount
// An undo-payment writes debit=0, credit=paymentDebit → net = +paymentDebit
// ================================================================
function normalizeLedgerEntry(e) {
  const debit = Number(e.debit || 0);
  const credit = Number(e.credit || 0);
  const net = credit - debit; // + means "you owe more", − means "you owe less"

  return {
    _id: e._id,
    owner: e.owner,
    supplier: e.supplier,
    type: e.type,
    direction: net >= 0 ? 'debit' : 'credit',
    amount: Math.abs(net),
    // Also keep raw fields in case anything downstream still needs them.
    debit,
    credit,
    balanceAfter: e.balanceAfter,
    reference: e.reference,
    referenceId: e.referenceId,
    description: e.description,
    paymentMethod: e.paymentMethod,
    performedBy: e.performedBy,
    transactionDate: e.transactionDate || e.createdAt || null,
    createdAt: e.createdAt,
  };
}

// ================================================================
// HELPERS — write a cash movement into the currently open session
// ================================================================
async function recordCashIn({
  ownerId,
  amount,
  type,
  reference,
  referenceId,
  description,
  paymentMethod,
  userId,
}) {
  if (!amount || amount <= 0) return null;

  const session = await CashSession.findOne({
    owner: ownerId,
    status: 'open',
  });
  if (!session) return null;

  const newBalance = session.expectedCash + amount;

  const tx = await CashTransaction.create({
    owner: ownerId,
    type,
    direction: 'in',
    amount,
    balanceAfter: newBalance,
    session: session._id,
    reference,
    referenceId,
    description,
    paymentMethod,
    performedBy: userId || null,
  });

  await CashSession.findOneAndUpdate(
    { _id: session._id, owner: ownerId },
    { expectedCash: newBalance }
  );

  return tx;
}

async function recordCashOut({
  ownerId,
  amount,
  type,
  reference,
  referenceId,
  description,
  paymentMethod,
  userId,
}) {
  if (!amount || amount <= 0) return null;

  const session = await CashSession.findOne({
    owner: ownerId,
    status: 'open',
  });
  if (!session) return null;

  const newBalance = session.expectedCash - amount;

  const tx = await CashTransaction.create({
    owner: ownerId,
    type,
    direction: 'out',
    amount,
    balanceAfter: newBalance,
    session: session._id,
    reference,
    referenceId,
    description,
    paymentMethod,
    performedBy: userId || null,
  });

  await CashSession.findOneAndUpdate(
    { _id: session._id, owner: ownerId },
    { expectedCash: newBalance }
  );

  return tx;
}

// ─────────────────────────────────────────────
// CREATE SUPPLIER  (unchanged)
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
      return res.status(400).json({ message: 'Name and phone are required' });
    }

    const existingSupplier = await Supplier.findOne({
      owner: req.user._id,
      phone,
    });
    if (existingSupplier) {
      return res.status(409).json({ message: 'Supplier with this phone already exists' });
    }

    const opening = Number(openingBalance) || 0;

    const supplier = await Supplier.create({
      owner: req.user._id,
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
      // Raw convention: positive opening ⇒ credit side (you owe them),
      // negative opening ⇒ debit side (they owe you / advance).
      await SupplierLedger.create({
        owner: req.user._id,
        supplier: supplier._id,
        type: 'opening',
        debit: opening < 0 ? Math.abs(opening) : 0,
        credit: opening > 0 ? opening : 0,
        balanceAfter: opening,
        description: 'Opening balance',
        performedBy: req.user._id,
      });
    }

    return res.status(201).json({
      message: 'Supplier created successfully',
      supplier,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Supplier already exists' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// GET SUPPLIERS  (unchanged)
// ─────────────────────────────────────────────
const getSuppliers = async (req, res) => {
  try {
    const { search, status, supplierType, sort, page = 1, limit = 100 } = req.query;

    const query = { owner: req.user._id };

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { company: { $regex: search, $options: 'i' } },
      ];
    }

    if (status) query.status = status;
    if (supplierType) query.supplierType = supplierType;

    const sortBy = sort ? sort.split(',').join(' ') : '-createdAt';

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const [suppliers, total] = await Promise.all([
      Supplier.find(query).sort(sortBy).skip(skip).limit(limitNum),
      Supplier.countDocuments(query),
    ]);

    return res.json({
      message: 'Suppliers fetched successfully',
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
// GET SINGLE SUPPLIER  (unchanged)
// ─────────────────────────────────────────────
const getSupplier = async (req, res) => {
  try {
    const supplier = await Supplier.findOne({
      _id: req.params.id,
      owner: req.user._id,
    });

    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found' });
    }

    return res.json({ supplier });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid supplier ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// UPDATE SUPPLIER  (unchanged)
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
    if (openingBalance !== undefined) updateData.currentBalance = openingBalance;

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ message: 'No fields to update' });
    }

    const updatedSupplier = await Supplier.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      updateData,
      { new: true, runValidators: true }
    );

    if (!updatedSupplier) {
      return res.status(404).json({ message: 'Supplier not found' });
    }

    return res.json({
      message: 'Supplier updated successfully',
      supplier: updatedSupplier,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Phone number already in use' });
    }
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid supplier ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// DELETE SUPPLIER  (unchanged)
// ─────────────────────────────────────────────
const deleteSupplier = async (req, res) => {
  try {
    const deletedSupplier = await Supplier.findOneAndDelete({
      _id: req.params.id,
      owner: req.user._id,
    });

    if (!deletedSupplier) {
      return res.status(404).json({ message: 'Supplier not found' });
    }

    return res.json({
      message: 'Supplier deleted successfully',
      supplier: deletedSupplier,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid supplier ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// DEACTIVATE / ACTIVATE  (unchanged)
// ─────────────────────────────────────────────
const deactivateSupplier = async (req, res) => {
  try {
    const supplier = await Supplier.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      { status: 'inactive' },
      { new: true }
    );

    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found' });
    }

    return res.json({
      message: 'Supplier deactivated successfully',
      supplier,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid supplier ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const activateSupplier = async (req, res) => {
  try {
    const supplier = await Supplier.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      { status: 'active' },
      { new: true }
    );

    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found' });
    }

    return res.json({
      message: 'Supplier activated successfully',
      supplier,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid supplier ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// SEARCH SUPPLIERS  (unchanged)
// ─────────────────────────────────────────────
const searchSuppliers = async (req, res) => {
  try {
    const { q } = req.query;

    if (!q) {
      return res.status(400).json({ message: "Search query 'q' is required" });
    }

    const suppliers = await Supplier.find({
      owner: req.user._id,
      $or: [
        { name: { $regex: q, $options: 'i' } },
        { phone: { $regex: q, $options: 'i' } },
        { email: { $regex: q, $options: 'i' } },
        { company: { $regex: q, $options: 'i' } },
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
// PURCHASE HISTORY  — now normalized
// ─────────────────────────────────────────────
const getPurchaseHistory = async (req, res) => {
  try {
    const { supplierId } = req.params;
    const { page = 1, limit = 20 } = req.query;

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const query = { owner: req.user._id, supplier: supplierId, type: 'purchase' };

    const [raw, total] = await Promise.all([
      SupplierLedger.find(query).sort('-transactionDate').skip(skip).limit(limitNum).lean(),
      SupplierLedger.countDocuments(query),
    ]);

    const purchases = raw.map(normalizeLedgerEntry);

    return res.json({
      message: 'Purchase history fetched',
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
// PAYMENTS MADE  — now normalized
// ─────────────────────────────────────────────
const getPayments = async (req, res) => {
  try {
    const { supplierId } = req.params;
    const { page = 1, limit = 20 } = req.query;

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const query = {
      owner: req.user._id,
      supplier: supplierId,
      $or: [{ type: 'payment' }, { type: 'adjustment', referenceId: { $ne: null } }],
    };

    const [raw, total] = await Promise.all([
      SupplierLedger.find(query)
        .populate('performedBy', 'username email')
        .sort('-transactionDate')
        .skip(skip)
        .limit(limitNum)
        .lean(),
      SupplierLedger.countDocuments(query),
    ]);

    const payments = raw.map(e => {
      const normalized = normalizeLedgerEntry(e);
      return {
        ...normalized,
        // Keep the field the frontend already reads for this tab:
        paymentDate: normalized.transactionDate,
      };
    });

    const totalAmount = payments.reduce((sum, p) => sum + (p.amount || 0), 0);

    return res.json({
      message: 'Payments fetched',
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      count: payments.length,
      totalAmount,
      payments,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid supplier ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// RETURNS TO SUPPLIER  — now normalized
// ─────────────────────────────────────────────
const getReturns = async (req, res) => {
  try {
    const { supplierId } = req.params;
    const { page = 1, limit = 20 } = req.query;

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const query = { owner: req.user._id, supplier: supplierId, type: 'return' };

    const [raw, total] = await Promise.all([
      SupplierLedger.find(query).sort('-transactionDate').skip(skip).limit(limitNum).lean(),
      SupplierLedger.countDocuments(query),
    ]);

    const returns = raw.map(normalizeLedgerEntry);

    return res.json({
      message: 'Returns fetched',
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
// OUTSTANDING BALANCE  (unchanged)
// ─────────────────────────────────────────────
const getOutstandingBalance = async (req, res) => {
  try {
    const supplier = await Supplier.findOne({
      _id: req.params.supplierId,
      owner: req.user._id,
    });

    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found' });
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
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid supplier ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// SUPPLIER STATEMENT  — normalized entries
// ─────────────────────────────────────────────
const getStatement = async (req, res) => {
  try {
    const { supplierId } = req.params;
    const { from, to } = req.query;

    const supplier = await Supplier.findOne({
      _id: supplierId,
      owner: req.user._id,
    });
    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found' });
    }

    const query = { owner: req.user._id, supplier: supplierId };

    if (from || to) {
      query.transactionDate = {};
      if (from) query.transactionDate.$gte = new Date(from);
      if (to) query.transactionDate.$lte = new Date(to);
    }

    const raw = await SupplierLedger.find(query)
      .sort({ transactionDate: 1 })
      .populate('performedBy', 'username email')
      .lean();

    const entries = raw.map(normalizeLedgerEntry);

    const totalDebit = entries.reduce((sum, e) => sum + e.debit, 0);
    const totalCredit = entries.reduce((sum, e) => sum + e.credit, 0);

    return res.json({
      message: 'Supplier statement fetched',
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
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid supplier ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// SUPPLIER LEDGER  — normalized entries
// ─────────────────────────────────────────────
const getLedger = async (req, res) => {
  try {
    const { supplierId } = req.params;
    const { type, page = 1, limit = 30 } = req.query;

    const query = { owner: req.user._id, supplier: supplierId };
    if (type) query.type = type;

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const [raw, total] = await Promise.all([
      SupplierLedger.find(query)
        .sort('-transactionDate')
        .skip(skip)
        .limit(limitNum)
        .populate('performedBy', 'username email')
        .lean(),
      SupplierLedger.countDocuments(query),
    ]);

    const entries = raw.map(normalizeLedgerEntry);

    return res.json({
      message: 'Supplier ledger fetched',
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      count: entries.length,
      entries,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid supplier ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// SUPPLIER PAYMENT — cash-out if paid in cash
// ─────────────────────────────────────────────
const supplierPayments = async (req, res) => {
  try {
    const {
      supplierId,
      amount,
      paymentMethod = 'cash',
      reference = '',
      description = '',
      paymentDate,
    } = req.body;

    if (!supplierId || !amount) {
      return res.status(400).json({ message: 'supplierId and amount are required' });
    }

    if (amount <= 0) {
      return res.status(400).json({ message: 'Payment amount must be positive' });
    }

    const supplier = await Supplier.findOne({
      _id: supplierId,
      owner: req.user._id,
    });
    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found' });
    }

    if (amount > supplier.currentBalance) {
      return res.status(400).json({
        message: `Payment exceeds outstanding payable (${supplier.currentBalance})`,
      });
    }

    const balanceBefore = supplier.currentBalance;
    const newBalance = balanceBefore - amount;

    supplier.currentBalance = newBalance;
    supplier.lastTransactionAt = new Date();
    await supplier.save();

    const paymentNumber = reference || (await getNextPaymentNumber(req.user._id));

    const ledgerEntry = await SupplierLedger.create({
      owner: req.user._id,
      supplier: supplier._id,
      type: 'payment',
      debit: amount,
      credit: 0,
      balanceAfter: newBalance,
      reference: paymentNumber,
      referenceId: null,
      description: description || `Supplier payment ${paymentNumber}`,
      paymentMethod,
      performedBy: req.user._id,
      transactionDate: paymentDate ? new Date(paymentDate) : new Date(),
    });

    // ---- Cash session integration ----
    // Cash paid to a supplier leaves the drawer.
    // Bank / cheque / online / card do NOT touch the drawer.
    if (paymentMethod === 'cash') {
      await recordCashOut({
        ownerId: req.user._id,
        amount: Number(amount),
        type: 'supplier_payment',
        reference: paymentNumber,
        referenceId: ledgerEntry._id,
        description: description || `Supplier payment ${paymentNumber}`,
        paymentMethod,
        userId: req.user._id,
      });
    }

    return res.status(201).json({
      message: 'Payment recorded successfully',
      receipt: {
        reference: ledgerEntry.reference,
        date: ledgerEntry.transactionDate,
        supplier: {
          id: supplier._id,
          name: supplier.name,
          phone: supplier.phone,
        },
        amount,
        paymentMethod,
        balanceBefore,
        balanceAfter: newBalance,
        notes: description,
      },
      ledgerEntry,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid supplier ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// SUPPLIER PAYMENT HISTORY  — normalized entries
// ─────────────────────────────────────────────
const getSupplierPaymentHistory = async (req, res) => {
  try {
    const { supplierId } = req.params;
    const { paymentMethod, from, to, page = 1, limit = 20 } = req.query;

    const query = {
      owner: req.user._id,
      supplier: supplierId,
      $or: [{ type: 'payment' }, { type: 'adjustment', referenceId: { $ne: null } }],
    };

    if (paymentMethod) query.paymentMethod = paymentMethod;

    if (from || to) {
      query.transactionDate = {};
      if (from) query.transactionDate.$gte = new Date(from);
      if (to) query.transactionDate.$lte = new Date(to);
    }

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const [raw, total] = await Promise.all([
      SupplierLedger.find(query)
        .populate('performedBy', 'username email')
        .sort('-transactionDate')
        .skip(skip)
        .limit(limitNum)
        .lean(),
      SupplierLedger.countDocuments(query),
    ]);

    const payments = raw.map(e => {
      const normalized = normalizeLedgerEntry(e);
      return {
        ...normalized,
        paymentDate: normalized.transactionDate,
      };
    });

    const totalAmount = payments.reduce((sum, p) => sum + (p.amount || 0), 0);

    return res.json({
      message: 'Supplier payments fetched',
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      count: payments.length,
      totalAmount,
      payments,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid supplier ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// UNDO SUPPLIER PAYMENT — cash-in (reverse of cash-out)
// ─────────────────────────────────────────────
const undoSupplierPayment = async (req, res) => {
  try {
    const paymentId = req.params.paymentId;

    const payment = await SupplierLedger.findOne({
      _id: paymentId,
      owner: req.user._id,
    });
    if (!payment) {
      return res.status(404).json({ message: 'Payment entry not found' });
    }

    if (payment.type !== 'payment') {
      return res.status(400).json({
        message: `Cannot undo a "${payment.type}" entry`,
      });
    }

    const supplier = await Supplier.findOne({
      _id: payment.supplier,
      owner: req.user._id,
    });
    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found' });
    }

    supplier.currentBalance += payment.debit;
    supplier.lastTransactionAt = new Date();
    await supplier.save();

    await SupplierLedger.create({
      owner: req.user._id,
      supplier: supplier._id,
      type: 'adjustment',
      debit: 0,
      credit: payment.debit,
      balanceAfter: supplier.currentBalance,
      reference: payment.reference,
      referenceId: payment._id,
      description: `Undo payment ${payment.reference}`,
      paymentMethod: payment.paymentMethod,
      performedBy: req.user._id,
    });

    // ---- Cash session integration ----
    // We recorded a cash-OUT when the payment went out.
    // Undoing means the cash physically returns to the drawer.
    if (payment.paymentMethod === 'cash') {
      await recordCashIn({
        ownerId: req.user._id,
        amount: Number(payment.debit),
        type: 'refund',
        reference: payment.reference,
        referenceId: payment._id,
        description: `Undo payment ${payment.reference}`,
        paymentMethod: 'cash',
        userId: req.user._id,
      });
    }

    return res.json({
      message: 'Payment undone successfully',
      newBalance: supplier.currentBalance,
      reversedAmount: payment.debit,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid payment ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// SUPPLIER LEDGER SUMMARY  (unchanged — aggregate math)
// ─────────────────────────────────────────────
const getSupplierLedgerSummary = async (req, res) => {
  try {
    const { supplierId } = req.params;

    const supplier = await Supplier.findOne({
      _id: supplierId,
      owner: req.user._id,
    });
    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found' });
    }

    const result = await SupplierLedger.aggregate([
      { $match: { owner: req.user._id, supplier: supplier._id } },
      {
        $group: {
          _id: null,
          totalDebit: { $sum: '$debit' },
          totalCredit: { $sum: '$credit' },
          totalPurchases: {
            $sum: { $cond: [{ $eq: ['$type', 'purchase'] }, '$credit', 0] },
          },
          totalPayments: {
            $sum: { $cond: [{ $eq: ['$type', 'payment'] }, '$debit', 0] },
          },
          totalReturns: {
            $sum: { $cond: [{ $eq: ['$type', 'return'] }, '$debit', 0] },
          },
          totalAdjustments: {
            $sum: {
              $cond: [{ $eq: ['$type', 'adjustment'] }, { $add: ['$debit', '$credit'] }, 0],
            },
          },
          entries: { $sum: 1 },
        },
      },
      {
        $project: {
          _id: 0,
          totalDebit: 1,
          totalCredit: 1,
          totalPurchases: 1,
          totalPayments: 1,
          totalReturns: 1,
          totalAdjustments: 1,
          entries: 1,
          netChange: { $subtract: ['$totalCredit', '$totalDebit'] },
        },
      },
    ]);

    const summary = result[0] || {
      totalDebit: 0,
      totalCredit: 0,
      totalPurchases: 0,
      totalPayments: 0,
      totalReturns: 0,
      totalAdjustments: 0,
      entries: 0,
      netChange: 0,
    };

    return res.json({
      supplierId: supplier._id,
      name: supplier.name,
      openingBalance: supplier.openingBalance,
      currentBalance: supplier.currentBalance,
      // Alias so the mobile hero card's "Closing" tile renders correctly.
      closingBalance: supplier.currentBalance,
      ...summary,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid supplier ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// SUPPLIER BALANCE HISTORY  (unchanged)
// ─────────────────────────────────────────────
const getSupplierBalanceHistory = async (req, res) => {
  try {
    const { supplierId } = req.params;
    const { from, to } = req.query;

    const supplier = await Supplier.findOne({
      _id: supplierId,
      owner: req.user._id,
    });
    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found' });
    }

    const query = { owner: req.user._id, supplier: supplierId };
    if (from || to) {
      query.transactionDate = {};
      if (from) query.transactionDate.$gte = new Date(from);
      if (to) query.transactionDate.$lte = new Date(to);
    }

    const entries = await SupplierLedger.find(query).sort({ transactionDate: 1 });

    const points = entries.map(e => ({
      date: e.transactionDate || e.createdAt || null,
      type: e.type,
      debit: e.debit,
      credit: e.credit,
      balance: e.balanceAfter,
    }));

    return res.json({
      supplierId: supplier._id,
      name: supplier.name,
      from: from || null,
      to: to || null,
      openingBalance: supplier.openingBalance,
      currentBalance: supplier.currentBalance,
      points,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid supplier ID' });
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
  activateSupplier,
  searchSuppliers,
  getPurchaseHistory,
  getPayments,
  getReturns,
  getOutstandingBalance,
  getStatement,
  getLedger,
  supplierPayments,
  getSupplierPaymentHistory,
  undoSupplierPayment,
  getSupplierLedgerSummary,
  getSupplierBalanceHistory,
};
