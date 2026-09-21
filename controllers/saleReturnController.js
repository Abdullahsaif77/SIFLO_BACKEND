const CashSession = require('../models/CashSession');
const CashTransaction = require('../models/CashTransaction');
const Customer = require('../models/Customer');
const CustomerLedger = require('../models/CustomerLedger');
const Inventory = require('../models/Inventory');
const Sale = require('../models/Sale');
const SaleReturn = require('../models/SaleReturn');
const StockMovement = require('../models/StockMovement');
const getNextReturnNumber = require('../utils/getNextReturnNumber');

// ─────────────────────────────────────────────
// LOCAL CASH HELPER
// ─────────────────────────────────────────────
async function logCashTransaction({
  type,
  direction,
  amount,
  reference,
  referenceId,
  description,
  performedBy,
}) {
  const openSession = await CashSession.findOne({ status: 'open' });
  if (!openSession) return null;

  const newBalance =
    direction === 'in' ? openSession.expectedCash + amount : openSession.expectedCash - amount;

  if (newBalance < 0) return null;

  const tx = await CashTransaction.create({
    type,
    direction,
    amount,
    balanceAfter: newBalance,
    session: openSession._id,
    reference,
    referenceId,
    description,
    performedBy,
  });

  openSession.expectedCash = newBalance;
  if (type === 'adjustment_in') openSession.totalAdjustmentsIn += amount;
  if (type === 'adjustment_out') openSession.totalAdjustmentsOut += amount;
  if (type === 'sale') openSession.totalCashSales += amount;
  if (type === 'customer_payment') openSession.totalCustomerPayments += amount;
  if (type === 'supplier_payment') openSession.totalSupplierPayments += amount;
  if (type === 'expense') openSession.totalExpenses += amount;
  if (type === 'refund') openSession.totalRefunds += amount;
  await openSession.save();

  return tx;
}

// ─────────────────────────────────────────────
// CREATE RETURN
// ─────────────────────────────────────────────
const createReturn = async (req, res) => {
  try {
    const {
      saleId,
      items,
      reason = '',
      notes = '',
      refundMethod = 'cash',
      restock = true,
    } = req.body;

    if (!saleId) {
      return res.status(400).json({ message: 'saleId is required' });
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'At least one item is required' });
    }

    const sale = await Sale.findById(saleId);
    if (!sale) {
      return res.status(404).json({ message: 'Sale not found' });
    }

    if (sale.status === 'cancelled') {
      return res.status(400).json({ message: 'Cannot return items from a cancelled sale' });
    }

    // 1. Compute how much of each product has already been returned
    const priorReturns = await SaleReturn.find({ sale: saleId, status: 'completed' });

    const alreadyReturned = {};
    for (const r of priorReturns) {
      for (const it of r.items) {
        const key = it.product.toString();
        alreadyReturned[key] = (alreadyReturned[key] || 0) + it.quantity;
      }
    }

    // 2. Prepare items + validate quantities
    const preparedItems = [];

    for (const item of items) {
      const saleItem = sale.items.find(si => si.product.toString() === item.product.toString());

      if (!saleItem) {
        return res.status(400).json({
          message: `Product ${item.product} was not part of this sale`,
        });
      }

      const returned = alreadyReturned[item.product.toString()] || 0;
      const availableToReturn = saleItem.quantity - returned;

      if (item.quantity <= 0) {
        return res.status(400).json({ message: `Invalid return quantity for ${saleItem.name}` });
      }

      if (item.quantity > availableToReturn) {
        return res.status(400).json({
          message: `Cannot return ${item.quantity} of ${saleItem.name}. Only ${availableToReturn} available.`,
        });
      }

      const lineSubtotal = item.quantity * saleItem.price;

      preparedItems.push({
        product: saleItem.product,
        name: saleItem.name,
        sku: saleItem.sku,
        quantity: item.quantity,
        price: saleItem.price,
        subtotal: lineSubtotal,
      });
    }

    const totalReturnAmount = preparedItems.reduce((sum, i) => sum + i.subtotal, 0);

    // 3. Split refund vs credit adjustment
    let refundAmount = 0;
    let creditAdjustment = 0;

    if (sale.remainingAmount > 0) {
      creditAdjustment = Math.min(totalReturnAmount, sale.remainingAmount);
      refundAmount = totalReturnAmount - creditAdjustment;
    } else {
      refundAmount = totalReturnAmount;
    }

    // 4. Generate return number
    const returnNumber = await getNextReturnNumber(req.user._id);

    // 5. Create SaleReturn document
    const saleReturn = await SaleReturn.create({
      returnNumber,
      sale: sale._id,
      invoiceNumber: sale.invoiceNumber,
      customer: sale.customer,
      customerName: sale.customerName,
      customerPhone: sale.customerPhone,
      items: preparedItems,
      totalReturnAmount,
      refundAmount,
      creditAdjustment,
      refundMethod,
      reason,
      notes,
      restock,
      performedBy: req.user ? req.user._id : null,
    });

    sale.status = 'returned';
    await sale.save();

    // 6. Restock inventory (if restock true)
    if (restock) {
      for (const item of preparedItems) {
        const inventory = await Inventory.findOneAndUpdate(
          { product: item.product },
          {
            $inc: { currentStock: item.quantity },
            $set: { lastMovementAt: new Date() },
          },
          { new: true }
        );

        if (inventory) {
          await StockMovement.create({
            product: item.product,
            type: 'return',
            quantity: item.quantity,
            previousStock: inventory.currentStock - item.quantity,
            newStock: inventory.currentStock,
            reason: 'sale return',
            reference: returnNumber,
            referenceId: saleReturn._id,
            performedBy: req.user ? req.user._id : null,
            location: inventory.location,
          });
        }
      }
    }

    // 7. Adjust customer balance if credit adjustment > 0
    if (sale.customer && creditAdjustment > 0) {
      const customer = await Customer.findById(sale.customer);

      if (customer) {
        const newBalance = customer.currentBalance - creditAdjustment;

        customer.currentBalance = newBalance;
        customer.lastTransactionAt = new Date();
        await customer.save();

        await CustomerLedger.create({
          customer: customer._id,
          type: 'return',
          debit: 0,
          credit: creditAdjustment,
          balanceAfter: newBalance,
          reference: returnNumber,
          referenceId: saleReturn._id,
          description: `Return ${returnNumber} for ${sale.invoiceNumber}`,
          performedBy: req.user ? req.user._id : null,
        });
      }
    }

    // 8. Cash refund (if cash)
    if (refundAmount > 0 && refundMethod === 'cash') {
      await logCashTransaction({
        type: 'refund',
        direction: 'out',
        amount: refundAmount,
        reference: returnNumber,
        referenceId: saleReturn._id,
        description: `Cash refund for ${returnNumber}`,
        performedBy: req.user ? req.user._id : null,
      });
    }

    return res.status(201).json({
      message: 'Return created successfully',
      saleReturn,
      summary: {
        totalReturnAmount,
        refundAmount,
        creditAdjustment,
        refundMethod,
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Return number conflict, try again' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// GET RETURNS (list + filter + paginate)
// ─────────────────────────────────────────────
const getReturns = async (req, res) => {
  try {
    const {
      sale,
      customer,
      status,
      refundMethod,
      from,
      to,
      sort,
      page = 1,
      limit = 10,
    } = req.query;

    const query = {};
    if (sale) query.sale = sale;
    if (customer) query.customer = customer;
    if (status) query.status = status;
    if (refundMethod) query.refundMethod = refundMethod;

    if (from || to) {
      query.createdAt = {};
      if (from) query.createdAt.$gte = new Date(from);
      if (to) query.createdAt.$lte = new Date(to);
    }

    const sortBy = sort ? sort.split(',').join(' ') : '-createdAt';

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const [returns, total] = await Promise.all([
      SaleReturn.find(query)
        .populate('sale', 'invoiceNumber grandTotal')
        .populate('customer', 'name phone')
        .populate('performedBy', 'username email')
        .sort(sortBy)
        .skip(skip)
        .limit(limitNum),
      SaleReturn.countDocuments(query),
    ]);

    const totalRefunded = returns.reduce((sum, r) => sum + r.refundAmount, 0);

    return res.json({
      message: 'Returns fetched successfully',
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      count: returns.length,
      totalRefunded,
      returns,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// GET SINGLE RETURN
// ─────────────────────────────────────────────
const getReturn = async (req, res) => {
  try {
    const saleReturn = await SaleReturn.findById(req.params.id)
      .populate('sale', 'invoiceNumber grandTotal paidAmount remainingAmount createdAt')
      .populate('customer', 'name phone email address')
      .populate('performedBy', 'username email');

    if (!saleReturn) {
      return res.status(404).json({ message: 'Return not found' });
    }

    return res.json({ saleReturn });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid return ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// SEARCH RETURNS
// ─────────────────────────────────────────────
const searchReturns = async (req, res) => {
  try {
    const { q } = req.query;

    if (!q) {
      return res.status(400).json({ message: "Search query 'q' is required" });
    }

    const returns = await SaleReturn.find({
      $or: [
        { returnNumber: { $regex: q, $options: 'i' } },
        { invoiceNumber: { $regex: q, $options: 'i' } },
        { customerName: { $regex: q, $options: 'i' } },
        { customerPhone: { $regex: q, $options: 'i' } },
      ],
    })
      .populate('sale', 'invoiceNumber')
      .populate('customer', 'name phone')
      .sort('-createdAt')
      .limit(20);

    return res.json({
      count: returns.length,
      returns,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// CANCEL RETURN
// ─────────────────────────────────────────────
const cancelReturn = async (req, res) => {
  try {
    const { reason = '' } = req.body;

    const saleReturn = await SaleReturn.findById(req.params.id);
    if (!saleReturn) {
      return res.status(404).json({ message: 'Return not found' });
    }

    if (saleReturn.status !== 'completed') {
      return res.status(400).json({ message: `Return is already ${saleReturn.status}` });
    }

    // Reverse restock
    if (saleReturn.restock) {
      for (const item of saleReturn.items) {
        const inventory = await Inventory.findOneAndUpdate(
          { product: item.product, currentStock: { $gte: item.quantity } },
          {
            $inc: { currentStock: -item.quantity },
            $set: { lastMovementAt: new Date() },
          },
          { new: true }
        );

        if (!inventory) {
          return res.status(400).json({
            message: `Cannot cancel — stock already consumed for ${item.name}`,
          });
        }

        await StockMovement.create({
          product: item.product,
          type: 'decrease',
          quantity: item.quantity,
          previousStock: inventory.currentStock + item.quantity,
          newStock: inventory.currentStock,
          reason: `return cancelled: ${reason}`,
          reference: saleReturn.returnNumber,
          referenceId: saleReturn._id,
          performedBy: req.user ? req.user._id : null,
          location: inventory.location,
        });
      }
    }

    // Reverse credit adjustment
    if (saleReturn.customer && saleReturn.creditAdjustment > 0) {
      const customer = await Customer.findById(saleReturn.customer);

      if (customer) {
        const newBalance = customer.currentBalance + saleReturn.creditAdjustment;

        customer.currentBalance = newBalance;
        customer.lastTransactionAt = new Date();
        await customer.save();

        await CustomerLedger.create({
          customer: customer._id,
          type: 'adjustment',
          debit: saleReturn.creditAdjustment,
          credit: 0,
          balanceAfter: newBalance,
          reference: saleReturn.returnNumber,
          referenceId: saleReturn._id,
          description: `Cancelled return ${saleReturn.returnNumber}: ${reason}`,
          performedBy: req.user ? req.user._id : null,
        });
      }
    }

    // Reverse cash refund
    if (saleReturn.refundAmount > 0 && saleReturn.refundMethod === 'cash') {
      await logCashTransaction({
        type: 'adjustment_in',
        direction: 'in',
        amount: saleReturn.refundAmount,
        reference: saleReturn.returnNumber,
        referenceId: saleReturn._id,
        description: `Cancelled return refund ${saleReturn.returnNumber}`,
        performedBy: req.user ? req.user._id : null,
      });
    }

    saleReturn.status = 'cancelled';
    saleReturn.notes = saleReturn.notes
      ? `${saleReturn.notes} | Cancelled: ${reason}`
      : `Cancelled: ${reason}`;
    await saleReturn.save();

    return res.json({
      message: 'Return cancelled successfully',
      saleReturn,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid return ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// GET RETURNS FOR A SALE
// ─────────────────────────────────────────────
const getReturnsBySale = async (req, res) => {
  try {
    const { saleId } = req.params;

    const sale = await Sale.findById(saleId);
    if (!sale) {
      return res.status(404).json({ message: 'Sale not found' });
    }

    const returns = await SaleReturn.find({ sale: saleId })
      .sort('-createdAt')
      .populate('performedBy', 'username');

    const alreadyReturned = {};
    for (const r of returns) {
      if (r.status !== 'completed') continue;
      for (const it of r.items) {
        const key = it.product.toString();
        alreadyReturned[key] = (alreadyReturned[key] || 0) + it.quantity;
      }
    }

    const returnableItems = sale.items.map(item => {
      const returned = alreadyReturned[item.product.toString()] || 0;
      return {
        product: item.product,
        name: item.name,
        sku: item.sku,
        soldQuantity: item.quantity,
        returnedQuantity: returned,
        availableToReturn: item.quantity - returned,
        price: item.price,
      };
    });

    return res.json({
      message: 'Sale returns fetched',
      sale: {
        id: sale._id,
        invoiceNumber: sale.invoiceNumber,
        grandTotal: sale.grandTotal,
      },
      returnableItems,
      returns,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid sale ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createReturn,
  getReturns,
  getReturn,
  searchReturns,
  cancelReturn,
  getReturnsBySale,
};
