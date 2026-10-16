const CashSession = require('../models/CashSession');
const CashTransaction = require('../models/CashTransaction');
const Inventory = require('../models/Inventory');
const Product = require('../models/products');
const Purchase = require('../models/Purchase');
const StockMovement = require('../models/StockMovement');
const Supplier = require('../models/Supplier');
const SupplierLedger = require('../models/SupplierLedger');
const getNextPurchaseNumber = require('../utils/getNextPurchaseNumber');

// ================================================================
// HELPER — rebuild supplier.currentBalance from opening + purchases
// ================================================================
async function recomputeSupplierBalance(supplierId, ownerId) {
  const supplier = await Supplier.findOne({
    _id: supplierId,
    owner: ownerId,
  });

  if (!supplier) return 0;

  const purchases = await Purchase.find({
    owner: ownerId,
    supplier: supplierId,
    status: 'completed',
  });

  const purchaseDue = purchases.reduce((sum, p) => sum + (p.remainingAmount || 0), 0);
  const balance = (supplier.openingBalance || 0) + purchaseDue;

  await Supplier.findOneAndUpdate(
    { _id: supplierId, owner: ownerId },
    { currentBalance: balance, lastTransactionAt: new Date() }
  );

  return balance;
}

// ================================================================
// HELPER — write a cash-out transaction into the open session (if any)
// ================================================================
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

// ================================================================
// HELPER — write a cash-in transaction into the open session (if any)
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

// ================================================================
// CREATE PURCHASE
// ================================================================
const createPurchase = async (req, res) => {
  try {
    const {
      supplier: supplierId,
      items,
      discount = 0,
      discountType = 'fixed',
      tax = 0,
      paidAmount = 0,
      paymentMethod = 'cash',
      notes = '',
    } = req.body;

    if (!supplierId) {
      return res.status(400).json({ message: 'Supplier is required' });
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'At least one item is required' });
    }

    const supplier = await Supplier.findOne({
      _id: supplierId,
      owner: req.user._id,
    });
    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found' });
    }

    const preparedItems = [];

    for (const item of items) {
      if (!item.product || !item.quantity || item.price === undefined) {
        return res.status(400).json({
          message: 'Each item needs product, quantity and price',
        });
      }

      const product = await Product.findOneAndUpdate(
        { _id: item.product, owner: req.user._id },
        { $inc: { currentStock: +item.quantity } },
        { new: true }
      );
      if (!product) {
        return res.status(404).json({
          message: `Product not found: ${item.product}`,
        });
      }

      const lineSubtotal = item.quantity * item.price - (item.discount || 0);

      preparedItems.push({
        product: product._id,
        name: product.name,
        sku: product.sku || '',
        quantity: item.quantity,
        price: item.price,
        discount: item.discount || 0,
        subtotal: lineSubtotal,
      });
    }

    const subtotal = preparedItems.reduce((sum, i) => sum + i.subtotal, 0);

    let discountAmount = 0;
    if (discountType === 'percent') {
      discountAmount = (subtotal * discount) / 100;
    } else {
      discountAmount = discount;
    }

    const grandTotal = subtotal - discountAmount + tax;

    if (paidAmount < 0 || paidAmount > grandTotal) {
      return res.status(400).json({
        message: 'Paid amount must be between 0 and grand total',
      });
    }

    const remainingAmount = grandTotal - paidAmount;

    let paymentStatus = 'paid';
    if (paidAmount === 0) paymentStatus = 'unpaid';
    else if (paidAmount < grandTotal) paymentStatus = 'partial';

    let purchaseType = 'cash';
    if (paidAmount === 0) purchaseType = 'credit';
    else if (paidAmount < grandTotal) purchaseType = 'partial';

    const invoiceNumber = await getNextPurchaseNumber(req.user._id);

    const purchase = await Purchase.create({
      owner: req.user._id,
      invoiceNumber,
      supplier: supplier._id,
      supplierName: supplier.name,
      supplierPhone: supplier.phone,
      items: preparedItems,
      subtotal,
      discount: discountAmount,
      discountType,
      tax,
      grandTotal,
      paidAmount,
      remainingAmount,
      paymentMethod,
      purchaseType,
      paymentStatus,
      notes,
      createdBy: req.user ? req.user._id : null,
    });

    // ---- Update inventory + stock movements ----
    for (const item of preparedItems) {
      const inventory = await Inventory.findOneAndUpdate(
        { owner: req.user._id, product: item.product },
        {
          $inc: { currentStock: item.quantity },
          $set: {
            costPrice: item.price,
            lastMovementAt: new Date(),
            lastRestockedAt: new Date(),
          },
          $setOnInsert: {
            minimumStockLevel: 0,
            maximumStockLevel: 0,
            location: 'main-warehouse',
          },
        },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      );

      await Product.updateOne(
        { _id: item.product, owner: req.user._id },
        { $set: { purchasePrice: item.price } }
      );

      if (inventory) {
        await StockMovement.create({
          owner: req.user._id,
          product: item.product,
          type: 'increase',
          quantity: item.quantity,
          previousStock: inventory.currentStock - item.quantity,
          newStock: inventory.currentStock,
          reason: 'purchase',
          reference: invoiceNumber,
          referenceId: purchase._id,
          performedBy: req.user ? req.user._id : null,
          location: inventory.location,
        });
      }
    }

    // ---- Ledger + balance (only when there's an outstanding amount) ----
    if (remainingAmount > 0) {
      const newBalance = await recomputeSupplierBalance(supplier._id, req.user._id);

      await SupplierLedger.create({
        owner: req.user._id,
        supplier: supplier._id,
        type: 'purchase',
        debit: paidAmount,
        credit: grandTotal,
        balanceAfter: newBalance,
        reference: invoiceNumber,
        referenceId: purchase._id,
        description: `Purchase ${invoiceNumber}`,
        paymentMethod,
        performedBy: req.user ? req.user._id : null,
      });
    }

    // ---- Cash session integration (cash payments only) ----
    // Cash physically leaves the drawer when you pay the supplier in cash.
    if (paymentMethod === 'cash' && paidAmount > 0) {
      await recordCashOut({
        ownerId: req.user._id,
        amount: paidAmount,
        type: 'purchase',
        reference: invoiceNumber,
        referenceId: purchase._id,
        description: `Purchase ${invoiceNumber}`,
        paymentMethod,
        userId: req.user ? req.user._id : null,
      });
    }

    return res.status(201).json({
      message: 'Purchase created successfully',
      purchase,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Invoice number conflict, try again' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ================================================================
// GET / SEARCH / FILTER  (unchanged)
// ================================================================
const getPurchases = async (req, res) => {
  try {
    const {
      supplier,
      paymentStatus,
      purchaseType,
      status,
      from,
      to,
      sort,
      page = 1,
      limit = 100,
    } = req.query;

    const query = { owner: req.user._id };

    if (supplier) query.supplier = supplier;
    if (paymentStatus) query.paymentStatus = paymentStatus;
    if (purchaseType) query.purchaseType = purchaseType;
    if (status) query.status = status;

    if (from || to) {
      query.createdAt = {};
      if (from) query.createdAt.$gte = new Date(from);
      if (to) query.createdAt.$lte = new Date(to);
    }

    const sortBy = sort ? sort.split(',').join(' ') : '-createdAt';

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const [purchases, total] = await Promise.all([
      Purchase.find(query)
        .populate('supplier', 'name phone')
        .populate('createdBy', 'username email')
        .sort(sortBy)
        .skip(skip)
        .limit(limitNum),
      Purchase.countDocuments(query),
    ]);

    return res.json({
      message: 'Purchases fetched successfully',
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

const getPurchase = async (req, res) => {
  try {
    const purchase = await Purchase.findOne({
      _id: req.params.id,
      owner: req.user._id,
    })
      .populate('supplier', 'name phone email address company')
      .populate('createdBy', 'username email')
      .populate('items.product', 'name sku');

    if (!purchase) {
      return res.status(404).json({ message: 'Purchase not found' });
    }

    return res.json({ purchase });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid purchase ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const searchPurchases = async (req, res) => {
  try {
    const { q } = req.query;

    if (!q) {
      return res.status(400).json({ message: "Search query 'q' is required" });
    }

    const purchases = await Purchase.find({
      owner: req.user._id,
      $or: [
        { invoiceNumber: { $regex: q, $options: 'i' } },
        { supplierName: { $regex: q, $options: 'i' } },
        { supplierPhone: { $regex: q, $options: 'i' } },
      ],
    })
      .populate('supplier', 'name phone')
      .sort('-createdAt')
      .limit(20);

    return res.json({
      count: purchases.length,
      purchases,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const filterPurchases = async (req, res) => {
  try {
    const {
      paymentStatus,
      purchaseType,
      status,
      supplier,
      minTotal,
      maxTotal,
      from,
      to,
      page = 1,
      limit = 100,
    } = req.query;

    const query = { owner: req.user._id };

    if (paymentStatus) query.paymentStatus = paymentStatus;
    if (purchaseType) query.purchaseType = purchaseType;
    if (status) query.status = status;
    if (supplier) query.supplier = supplier;

    if (minTotal || maxTotal) {
      query.grandTotal = {};
      if (minTotal) query.grandTotal.$gte = Number(minTotal);
      if (maxTotal) query.grandTotal.$lte = Number(maxTotal);
    }

    if (from || to) {
      query.createdAt = {};
      if (from) query.createdAt.$gte = new Date(from);
      if (to) query.createdAt.$lte = new Date(to);
    }

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const [purchases, total] = await Promise.all([
      Purchase.find(query)
        .populate('supplier', 'name phone')
        .sort('-createdAt')
        .skip(skip)
        .limit(limitNum),
      Purchase.countDocuments(query),
    ]);

    return res.json({
      message: 'Purchases filtered successfully',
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

// ================================================================
// CANCEL PURCHASE
// ================================================================
const cancelPurchase = async (req, res) => {
  try {
    const { reason = '' } = req.body;

    const purchase = await Purchase.findOne({
      _id: req.params.id,
      owner: req.user._id,
    });
    if (!purchase) {
      return res.status(404).json({ message: 'Purchase not found' });
    }

    if (purchase.status !== 'completed') {
      return res.status(400).json({
        message: `Purchase is already ${purchase.status}`,
      });
    }

    // Verify every item still has enough stock to remove
    for (const item of purchase.items) {
      const existing = await Inventory.findOne({
        owner: req.user._id,
        product: item.product,
      });

      if (!existing || existing.currentStock < item.quantity) {
        return res.status(400).json({
          message: `Cannot cancel — ${item.name} has already been sold. Available: ${
            existing?.currentStock ?? 0
          }, need to remove: ${item.quantity}`,
        });
      }
    }

    // Decrement stock + write movements
    for (const item of purchase.items) {
      const inventory = await Inventory.findOneAndUpdate(
        { owner: req.user._id, product: item.product },
        {
          $inc: { currentStock: -item.quantity },
          $set: { lastMovementAt: new Date() },
        },
        { new: true }
      );

      if (!inventory) {
        return res.status(400).json({
          message: `Inventory not found for product ${item.name}`,
        });
      }

      await StockMovement.create({
        owner: req.user._id,
        product: item.product,
        type: 'decrease',
        quantity: item.quantity,
        previousStock: inventory.currentStock + item.quantity,
        newStock: inventory.currentStock,
        reason: `purchase cancelled: ${reason}`,
        reference: purchase.invoiceNumber,
        referenceId: purchase._id,
        performedBy: req.user ? req.user._id : null,
        location: inventory.location,
      });
    }

    // Mark cancelled first, THEN recompute balance so the cancelled
    // purchase is excluded from the sum.
    purchase.status = 'cancelled';
    purchase.notes = purchase.notes
      ? `${purchase.notes} | Cancelled: ${reason}`
      : `Cancelled: ${reason}`;
    await purchase.save();

    // Ledger entry + recomputed balance
    if (purchase.remainingAmount > 0) {
      const supplier = await Supplier.findOne({
        _id: purchase.supplier,
        owner: req.user._id,
      });

      if (supplier) {
        const newBalance = await recomputeSupplierBalance(supplier._id, req.user._id);

        await SupplierLedger.create({
          owner: req.user._id,
          supplier: supplier._id,
          type: 'return',
          debit: purchase.grandTotal,
          credit: purchase.paidAmount,
          balanceAfter: newBalance,
          reference: purchase.invoiceNumber,
          referenceId: purchase._id,
          description: `Cancelled purchase ${purchase.invoiceNumber}: ${reason}`,
          paymentMethod: purchase.paymentMethod,
          performedBy: req.user ? req.user._id : null,
        });
      }
    }

    // ---- Cash session integration: refund cash back INTO drawer ----
    // Only when the original purchase was a cash purchase AND cash was paid.
    if (purchase.paymentMethod === 'cash' && purchase.paidAmount > 0) {
      await recordCashIn({
        ownerId: req.user._id,
        amount: purchase.paidAmount,
        type: 'refund',
        reference: purchase.invoiceNumber,
        referenceId: purchase._id,
        description: `Cancelled purchase ${purchase.invoiceNumber}: ${reason}`,
        paymentMethod: purchase.paymentMethod,
        userId: req.user ? req.user._id : null,
      });
    }

    return res.json({
      message: 'Purchase cancelled successfully',
      purchase,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid purchase ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createPurchase,
  getPurchases,
  getPurchase,
  searchPurchases,
  filterPurchases,
  cancelPurchase,
};
