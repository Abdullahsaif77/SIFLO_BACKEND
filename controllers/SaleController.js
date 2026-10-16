const CashSession = require('../models/CashSession');
const CashTransaction = require('../models/CashTransaction');
const Customer = require('../models/Customer');
const CustomerLedger = require('../models/CustomerLedger');
const Inventory = require('../models/Inventory');
const Product = require('../models/products');
const Sale = require('../models/Sale');
const StockMovement = require('../models/StockMovement');
const getNextInvoiceNumber = require('../utils/getNextInvoiceNumber');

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
// CREATE SALE
// ================================================================
const createSale = async (req, res) => {
  try {
    const {
      customer: customerId,
      customerName,
      customerPhone,
      items,
      discount = 0,
      discountType = 'fixed',
      tax = 0,
      paidAmount = 0,
      paymentMethod = 'cash',
      notes = '',
    } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'At least one item is required' });
    }

    const preparedItems = [];

    for (const item of items) {
      if (!item.product || !item.quantity || item.price === undefined) {
        return res.status(400).json({
          message: 'Each item needs product, quantity and price',
        });
      }

      const product = await Product.findOne({
        _id: item.product,
        owner: req.user._id,
      });
      if (!product) {
        return res.status(404).json({
          message: `Product not found: ${item.product}`,
        });
      }

      const inv = await Inventory.findOne({
        owner: req.user._id,
        product: item.product,
      });
      const costPrice = inv ? inv.costPrice : 0;

      const lineSubtotal = item.quantity * item.price - (item.discount || 0);

      preparedItems.push({
        product: product._id,
        name: product.name,
        sku: product.sku || '',
        quantity: item.quantity,
        price: item.price,
        costPrice,
        discount: item.discount || 0,
        subtotal: lineSubtotal,
        profit: 0,
        profitMargin: 0,
      });
    }

    const subtotal = preparedItems.reduce((sum, i) => sum + i.subtotal, 0);
    const totalCost = preparedItems.reduce((sum, i) => sum + i.costPrice * i.quantity, 0);

    let discountAmount = 0;
    if (discountType === 'percent') {
      discountAmount = (subtotal * discount) / 100;
    } else {
      discountAmount = discount;
    }

    const grandTotal = subtotal - discountAmount + tax;
    const revenueAfterDiscount = subtotal - discountAmount;

    const discountRatio = subtotal > 0 ? revenueAfterDiscount / subtotal : 1;

    for (const item of preparedItems) {
      const discountedSubtotal = item.subtotal * discountRatio;
      const lineCost = item.costPrice * item.quantity;
      const lineProfit = discountedSubtotal - lineCost;
      const lineMargin = discountedSubtotal > 0 ? (lineProfit / discountedSubtotal) * 100 : 0;

      item.profit = Number(lineProfit.toFixed(2));
      item.profitMargin = Number(lineMargin.toFixed(2));
    }

    const totalProfit = preparedItems.reduce((sum, i) => sum + i.profit, 0);
    const profitMargin =
      revenueAfterDiscount > 0
        ? Number(((totalProfit / revenueAfterDiscount) * 100).toFixed(2))
        : 0;

    if (paidAmount < 0 || paidAmount > grandTotal) {
      return res.status(400).json({
        message: 'Paid amount must be between 0 and grand total',
      });
    }

    const remainingAmount = grandTotal - paidAmount;

    let paymentStatus = 'paid';
    if (paidAmount === 0) paymentStatus = 'unpaid';
    else if (paidAmount < grandTotal) paymentStatus = 'partial';

    let saleType = 'cash';
    if (paidAmount === 0) saleType = 'credit';
    else if (paidAmount < grandTotal) saleType = 'partial';

    let customer = null;
    if (customerId) {
      customer = await Customer.findOne({
        _id: customerId,
        owner: req.user._id,
      });
      if (!customer) {
        return res.status(404).json({ message: 'Customer not found' });
      }
    }

    if ((saleType === 'credit' || saleType === 'partial') && !customer) {
      return res.status(400).json({
        message: 'Credit/partial sales require a registered customer',
      });
    }

    const invoiceNumber = await getNextInvoiceNumber(req.user._id);

    const sale = await Sale.create({
      owner: req.user._id,
      invoiceNumber,
      customer: customer ? customer._id : null,
      customerName: customer ? customer.name : customerName || 'Walk-in Customer',
      customerPhone: customer ? customer.phone : customerPhone || '',
      items: preparedItems,
      subtotal,
      discount: discountAmount,
      discountType,
      tax,
      grandTotal,
      paidAmount,
      remainingAmount,
      paymentMethod,
      saleType,
      paymentStatus,
      notes,
      cashier: req.user ? req.user._id : null,
      totalCost,
      totalProfit,
      profitMargin,
    });

    // ---- Stock decrement ----
    // Decrement BOTH Inventory.currentStock and Product.currentStock so
    // they stay in sync.
    for (const item of preparedItems) {
      const inventory = await Inventory.findOneAndUpdate(
        {
          owner: req.user._id,
          product: item.product,
          currentStock: { $gte: item.quantity },
        },
        {
          $inc: { currentStock: -item.quantity },
          $set: { lastMovementAt: new Date() },
        },
        { new: true }
      );

      if (!inventory) {
        await Sale.findOneAndDelete({ _id: sale._id, owner: req.user._id });
        return res.status(400).json({
          message: `Insufficient stock for ${item.name}`,
        });
      }

      // Mirror the decrement on the Product document
      await Product.updateOne(
        { _id: item.product, owner: req.user._id },
        { $inc: { currentStock: -item.quantity } }
      );

      await StockMovement.create({
        owner: req.user._id,
        product: item.product,
        type: 'decrease',
        quantity: item.quantity,
        previousStock: inventory.currentStock + item.quantity,
        newStock: inventory.currentStock,
        reason: 'sale',
        reference: invoiceNumber,
        referenceId: sale._id,
        performedBy: req.user ? req.user._id : null,
        location: inventory.location,
      });
    }

    // ---- Customer ledger (for credit / partial) ----
    if (customer && remainingAmount > 0) {
      const newBalance = customer.currentBalance + remainingAmount;

      await Customer.findOneAndUpdate(
        { _id: customer._id, owner: req.user._id },
        {
          currentBalance: newBalance,
          lastTransactionAt: new Date(),
        }
      );

      await CustomerLedger.create({
        owner: req.user._id,
        customer: customer._id,
        type: 'sale',
        debit: grandTotal,
        credit: paidAmount,
        balanceAfter: newBalance,
        reference: invoiceNumber,
        referenceId: sale._id,
        description: `Sale ${invoiceNumber}`,
        paymentMethod,
        performedBy: req.user ? req.user._id : null,
      });
    }

    // ---- Cash session integration (cash payments only) ----
    // Only cash physically hits the drawer.
    // Card / bank / online / credit do NOT touch the cash drawer.
    if (paymentMethod === 'cash' && paidAmount > 0) {
      await recordCashIn({
        ownerId: req.user._id,
        amount: paidAmount,
        type: 'sale',
        reference: invoiceNumber,
        referenceId: sale._id,
        description: `Sale ${invoiceNumber}`,
        paymentMethod,
        userId: req.user ? req.user._id : null,
      });
    }

    return res.status(201).json({
      message: 'Sale created successfully',
      sale,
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
const getSales = async (req, res) => {
  try {
    const {
      customer,
      paymentStatus,
      saleType,
      status,
      cashier,
      from,
      to,
      sort,
      page = 1,
      limit = 100,
    } = req.query;

    const query = { owner: req.user._id };

    if (customer) query.customer = customer;
    if (paymentStatus) query.paymentStatus = paymentStatus;
    if (saleType) query.saleType = saleType;
    if (status) query.status = status;
    if (cashier) query.cashier = cashier;

    if (from || to) {
      query.createdAt = {};
      if (from) query.createdAt.$gte = new Date(from);
      if (to) query.createdAt.$lte = new Date(to);
    }

    const sortBy = sort ? sort.split(',').join(' ') : '-createdAt';

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const [sales, total] = await Promise.all([
      Sale.find(query)
        .populate('customer', 'name phone')
        .populate('cashier', 'username email')
        .sort(sortBy)
        .skip(skip)
        .limit(limitNum),
      Sale.countDocuments(query),
    ]);

    return res.json({
      message: 'Sales fetched successfully',
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      count: sales.length,
      sales,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getSale = async (req, res) => {
  try {
    const sale = await Sale.findOne({
      _id: req.params.id,
      owner: req.user._id,
    })
      .populate('customer', 'name phone email address')
      .populate('cashier', 'username email')
      .populate('items.product', 'name sku');

    if (!sale) {
      return res.status(404).json({ message: 'Sale not found' });
    }

    return res.json({ sale });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid sale ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const searchSales = async (req, res) => {
  try {
    const { q } = req.query;

    if (!q) {
      return res.status(400).json({ message: "Search query 'q' is required" });
    }

    const sales = await Sale.find({
      owner: req.user._id,
      $or: [
        { invoiceNumber: { $regex: q, $options: 'i' } },
        { customerName: { $regex: q, $options: 'i' } },
        { customerPhone: { $regex: q, $options: 'i' } },
      ],
    })
      .populate('customer', 'name phone')
      .sort('-createdAt')
      .limit(20);

    return res.json({
      count: sales.length,
      sales,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const filterSales = async (req, res) => {
  try {
    const {
      paymentStatus,
      saleType,
      status,
      customer,
      cashier,
      minTotal,
      maxTotal,
      from,
      to,
      page = 1,
      limit = 100,
    } = req.query;

    const query = { owner: req.user._id };

    if (paymentStatus) query.paymentStatus = paymentStatus;
    if (saleType) query.saleType = saleType;
    if (status) query.status = status;
    if (customer) query.customer = customer;
    if (cashier) query.cashier = cashier;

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

    const [sales, total] = await Promise.all([
      Sale.find(query)
        .populate('customer', 'name phone')
        .sort('-createdAt')
        .skip(skip)
        .limit(limitNum),
      Sale.countDocuments(query),
    ]);

    return res.json({
      message: 'Sales filtered successfully',
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      count: sales.length,
      sales,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ================================================================
// CANCEL SALE
// ================================================================
const cancelSale = async (req, res) => {
  try {
    const saleId = req.params.id;
    const { reason = '' } = req.body;

    const sale = await Sale.findOne({
      _id: saleId,
      owner: req.user._id,
    });
    if (!sale) {
      return res.status(404).json({ message: 'Sale not found' });
    }

    if (sale.status !== 'completed') {
      return res.status(400).json({
        message: `Sale is already ${sale.status}`,
      });
    }

    // ---- Restore stock ----
    // Restore BOTH Inventory.currentStock and Product.currentStock so
    // they stay in sync.
    for (const item of sale.items) {
      const inventory = await Inventory.findOneAndUpdate(
        { owner: req.user._id, product: item.product },
        {
          $inc: { currentStock: item.quantity },
          $set: { lastMovementAt: new Date() },
        },
        { new: true }
      );

      if (!inventory) {
        return res.status(400).json({
          message: `Inventory not found for product ${item.name}`,
        });
      }

      // Mirror the restore on the Product document
      await Product.updateOne(
        { _id: item.product, owner: req.user._id },
        { $inc: { currentStock: item.quantity } }
      );

      await StockMovement.create({
        owner: req.user._id,
        product: item.product,
        type: 'return',
        quantity: item.quantity,
        previousStock: inventory.currentStock - item.quantity,
        newStock: inventory.currentStock,
        reason: `sale cancelled: ${reason}`,
        reference: sale.invoiceNumber,
        referenceId: sale._id,
        performedBy: req.user ? req.user._id : null,
        location: inventory.location,
      });
    }

    // ---- Reverse customer ledger (credit / partial) ----
    if (sale.customer && sale.remainingAmount > 0) {
      const customer = await Customer.findOne({
        _id: sale.customer,
        owner: req.user._id,
      });

      if (customer) {
        const newBalance = customer.currentBalance - sale.remainingAmount;

        await Customer.findOneAndUpdate(
          { _id: customer._id, owner: req.user._id },
          {
            currentBalance: newBalance,
            lastTransactionAt: new Date(),
          }
        );

        await CustomerLedger.create({
          owner: req.user._id,
          customer: customer._id,
          type: 'return',
          debit: sale.paidAmount,
          credit: sale.grandTotal,
          balanceAfter: newBalance,
          reference: sale.invoiceNumber,
          referenceId: sale._id,
          description: `Cancelled sale ${sale.invoiceNumber}: ${reason}`,
          paymentMethod: sale.paymentMethod,
          performedBy: req.user ? req.user._id : null,
        });
      }
    }

    // ---- Cash session integration: refund cash OUT of drawer ----
    // Only when the original sale was a cash sale AND cash was received.
    if (sale.paymentMethod === 'cash' && sale.paidAmount > 0) {
      await recordCashOut({
        ownerId: req.user._id,
        amount: sale.paidAmount,
        type: 'refund',
        reference: sale.invoiceNumber,
        referenceId: sale._id,
        description: `Cancelled sale ${sale.invoiceNumber}: ${reason}`,
        paymentMethod: sale.paymentMethod,
        userId: req.user ? req.user._id : null,
      });
    }

    sale.status = 'cancelled';
    sale.notes = sale.notes ? `${sale.notes} | Cancelled: ${reason}` : `Cancelled: ${reason}`;
    await sale.save();

    return res.json({
      message: 'Sale cancelled successfully',
      sale,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid sale ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ================================================================
// UPDATE SALE STATUS (unchanged)
// ================================================================
const updateSaleStatus = async (req, res) => {
  try {
    const { status } = req.body;

    if (!status) {
      return res.status(400).json({ message: 'Status is required' });
    }

    const allowed = ['completed', 'cancelled', 'returned'];
    if (!allowed.includes(status)) {
      return res.status(400).json({
        message: `Status must be one of: ${allowed.join(', ')}`,
      });
    }

    const sale = await Sale.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      { status },
      { new: true, runValidators: true }
    );

    if (!sale) {
      return res.status(404).json({ message: 'Sale not found' });
    }

    return res.json({
      message: 'Sale status updated successfully',
      sale,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid sale ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ================================================================
// DAILY SALES (unchanged)
// ================================================================
const getDailySales = async (req, res) => {
  try {
    const { date, from, to } = req.query;

    let start, end;

    if (date) {
      start = new Date(date);
      start.setHours(0, 0, 0, 0);
      end = new Date(date);
      end.setHours(23, 59, 59, 999);
    } else if (from && to) {
      start = new Date(from);
      start.setHours(0, 0, 0, 0);
      end = new Date(to);
      end.setHours(23, 59, 59, 999);
    } else {
      start = new Date();
      start.setHours(0, 0, 0, 0);
      end = new Date();
      end.setHours(23, 59, 59, 999);
    }

    const result = await Sale.aggregate([
      {
        $match: {
          owner: req.user._id,
          createdAt: { $gte: start, $lte: end },
          status: 'completed',
        },
      },
      {
        $group: {
          _id: null,
          totalSales: { $sum: 1 },
          totalRevenue: { $sum: '$grandTotal' },
          totalPaid: { $sum: '$paidAmount' },
          totalRemaining: { $sum: '$remainingAmount' },
          totalDiscount: { $sum: '$discount' },
          totalTax: { $sum: '$tax' },
          totalCost: { $sum: '$totalCost' },
          totalProfit: { $sum: '$totalProfit' },
          cashSales: {
            $sum: { $cond: [{ $eq: ['$saleType', 'cash'] }, 1, 0] },
          },
          creditSales: {
            $sum: { $cond: [{ $eq: ['$saleType', 'credit'] }, 1, 0] },
          },
          partialSales: {
            $sum: { $cond: [{ $eq: ['$saleType', 'partial'] }, 1, 0] },
          },
          paidSales: {
            $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, 1, 0] },
          },
          unpaidSales: {
            $sum: { $cond: [{ $eq: ['$paymentStatus', 'unpaid'] }, 1, 0] },
          },
          partialPaymentSales: {
            $sum: { $cond: [{ $eq: ['$paymentStatus', 'partial'] }, 1, 0] },
          },
        },
      },
      {
        $project: {
          _id: 0,
          grossMargin: {
            $cond: [
              { $gt: ['$totalRevenue', 0] },
              {
                $multiply: [{ $divide: ['$totalProfit', '$totalRevenue'] }, 100],
              },
              0,
            ],
          },
          totalSales: 1,
          totalRevenue: 1,
          totalPaid: 1,
          totalRemaining: 1,
          totalDiscount: 1,
          totalTax: 1,
          totalCost: 1,
          totalProfit: 1,
          cashSales: 1,
          creditSales: 1,
          partialSales: 1,
          paidSales: 1,
          unpaidSales: 1,
          partialPaymentSales: 1,
        },
      },
    ]);

    const summary = result[0] || {
      totalSales: 0,
      totalRevenue: 0,
      totalPaid: 0,
      totalRemaining: 0,
      totalDiscount: 0,
      totalTax: 0,
      totalCost: 0,
      totalProfit: 0,
      grossMargin: 0,
      cashSales: 0,
      creditSales: 0,
      partialSales: 0,
      paidSales: 0,
      unpaidSales: 0,
      partialPaymentSales: 0,
    };

    return res.json({
      message: 'Daily sales summary',
      from: start,
      to: end,
      summary,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ================================================================
// DAILY BREAKDOWN (unchanged)
// ================================================================
const getDailyBreakdown = async (req, res) => {
  try {
    const { from, to } = req.query;

    let start, end;

    if (from && to) {
      start = new Date(from);
      start.setHours(0, 0, 0, 0);
      end = new Date(to);
      end.setHours(23, 59, 59, 999);
    } else {
      end = new Date();
      end.setHours(23, 59, 59, 999);
      start = new Date();
      start.setDate(start.getDate() - 6);
      start.setHours(0, 0, 0, 0);
    }

    const breakdown = await Sale.aggregate([
      {
        $match: {
          owner: req.user._id,
          createdAt: { $gte: start, $lte: end },
          status: 'completed',
        },
      },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' },
            day: { $dayOfMonth: '$createdAt' },
          },
          totalSales: { $sum: 1 },
          totalRevenue: { $sum: '$grandTotal' },
          totalPaid: { $sum: '$paidAmount' },
          totalRemaining: { $sum: '$remainingAmount' },
          totalCost: { $sum: '$totalCost' },
          totalProfit: { $sum: '$totalProfit' },
        },
      },
      { $sort: { '_id.year': -1, '_id.month': -1, '_id.day': -1 } },
      {
        $project: {
          _id: 0,
          date: {
            $dateFromParts: {
              year: '$_id.year',
              month: '$_id.month',
              day: '$_id.day',
            },
          },
          totalSales: 1,
          totalRevenue: 1,
          totalPaid: 1,
          totalRemaining: 1,
          totalCost: 1,
          totalProfit: 1,
        },
      },
    ]);

    return res.json({
      message: 'Daily sales breakdown',
      from: start,
      to: end,
      days: breakdown.length,
      breakdown,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createSale,
  getSales,
  getSale,
  searchSales,
  filterSales,
  cancelSale,
  updateSaleStatus,
  getDailySales,
  getDailyBreakdown,
};
