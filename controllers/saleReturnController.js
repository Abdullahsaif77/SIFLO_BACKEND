const CashSession = require('../models/CashSession');
const CashTransaction = require('../models/CashTransaction');
const Customer = require('../models/Customer');
const CustomerLedger = require('../models/CustomerLedger');
const Inventory = require('../models/Inventory');
const Product = require('../models/products');
const Sale = require('../models/Sale');
const SaleReturn = require('../models/SaleReturn');
const StockMovement = require('../models/StockMovement');
const getNextReturnNumber = require('../utils/getNextReturnNumber');

// ================================================================
// HELPER — write a cash transaction into the open session (if any)
// ================================================================
async function logCashTransaction({
  owner,
  type,
  direction,
  amount,
  reference,
  referenceId,
  description,
  performedBy,
}) {
  if (!amount || amount <= 0) return null;

  const openSession = await CashSession.findOne({ owner, status: 'open' });
  if (!openSession) return null;

  const newBalance =
    direction === 'in' ? openSession.expectedCash + amount : openSession.expectedCash - amount;

  if (newBalance < 0) return null;

  const tx = await CashTransaction.create({
    owner,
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

// ================================================================
// CREATE SALE RETURN
// ================================================================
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

    const sale = await Sale.findOne({
      _id: saleId,
      owner: req.user._id,
    });
    if (!sale) {
      return res.status(404).json({ message: 'Sale not found' });
    }

    if (sale.status === 'cancelled') {
      return res.status(400).json({ message: 'Cannot return items from a cancelled sale' });
    }

    // ---- Calculate already-returned quantities ----
    const priorReturns = await SaleReturn.find({
      owner: req.user._id,
      sale: saleId,
      status: 'completed',
    });

    const alreadyReturned = {};
    for (const r of priorReturns) {
      for (const it of r.items) {
        const key = it.product.toString();
        alreadyReturned[key] = (alreadyReturned[key] || 0) + it.quantity;
      }
    }

    // ---- Build return items, snapshotting costPrice from sale items ----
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
        return res.status(400).json({
          message: `Invalid return quantity for ${saleItem.name}`,
        });
      }

      if (item.quantity > availableToReturn) {
        return res.status(400).json({
          message: `Cannot return ${item.quantity} of ${saleItem.name}. Only ${availableToReturn} available.`,
        });
      }

      // ✅ Snapshot costPrice from the ORIGINAL sale item so that
      // report aggregations can correctly reduce COGS on return.
      const costPrice = saleItem.costPrice != null ? saleItem.costPrice : 0;

      const lineSubtotal = item.quantity * saleItem.price;

      preparedItems.push({
        product: saleItem.product,
        name: saleItem.name,
        sku: saleItem.sku || '',
        quantity: item.quantity,
        price: saleItem.price,
        costPrice, // ✅ snapshot
        subtotal: lineSubtotal,
      });
    }

    const totalReturnAmount = preparedItems.reduce((sum, i) => sum + i.subtotal, 0);

    // ---- Decide how to settle: credit note against outstanding, then refund ----
    let refundAmount = 0;
    let creditAdjustment = 0;

    if (sale.remainingAmount > 0) {
      creditAdjustment = Math.min(totalReturnAmount, sale.remainingAmount);
      refundAmount = totalReturnAmount - creditAdjustment;
    } else {
      refundAmount = totalReturnAmount;
    }

    const returnNumber = await getNextReturnNumber(req.user._id);

    const saleReturn = await SaleReturn.create({
      owner: req.user._id,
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

    // ✅ REMOVED: the two lines that flipped the parent sale to 'returned'.
    // The sale stays 'completed' so reports can still see it. Returns live
    // in their own collection and are subtracted by the report aggregations.

    // ---- Restock inventory ----
    if (restock) {
      for (const item of preparedItems) {
        const inventory = await Inventory.findOneAndUpdate(
          { owner: req.user._id, product: item.product },
          {
            $inc: { currentStock: item.quantity },
            $set: { lastMovementAt: new Date() },
          },
          { new: true }
        );

        // ✅ Mirror the restock on Product.currentStock as well
        await Product.updateOne(
          { _id: item.product, owner: req.user._id },
          { $inc: { currentStock: item.quantity } }
        );

        if (inventory) {
          await StockMovement.create({
            owner: req.user._id,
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

    // ---- Customer ledger (reduce outstanding) ----
    if (sale.customer && creditAdjustment > 0) {
      const customer = await Customer.findOne({
        _id: sale.customer,
        owner: req.user._id,
      });

      if (customer) {
        const newBalance = customer.currentBalance - creditAdjustment;

        customer.currentBalance = newBalance;
        customer.lastTransactionAt = new Date();
        await customer.save();

        await CustomerLedger.create({
          owner: req.user._id,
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

    // ---- Cash refund (only if cash) ----
    if (refundAmount > 0 && refundMethod === 'cash') {
      await logCashTransaction({
        owner: req.user._id,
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

// ================================================================
// GET / SEARCH
// ================================================================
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
      limit = 100,
    } = req.query;

    const query = { owner: req.user._id };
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

const getReturn = async (req, res) => {
  try {
    const saleReturn = await SaleReturn.findOne({
      _id: req.params.id,
      owner: req.user._id,
    })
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

const searchReturns = async (req, res) => {
  try {
    const { q } = req.query;

    if (!q) {
      return res.status(400).json({ message: "Search query 'q' is required" });
    }

    const returns = await SaleReturn.find({
      owner: req.user._id,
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

// ================================================================
// CANCEL RETURN
// ================================================================
const cancelReturn = async (req, res) => {
  try {
    const { reason = '' } = req.body;

    const saleReturn = await SaleReturn.findOne({
      _id: req.params.id,
      owner: req.user._id,
    });
    if (!saleReturn) {
      return res.status(404).json({ message: 'Return not found' });
    }

    if (saleReturn.status !== 'completed') {
      return res.status(400).json({ message: `Return is already ${saleReturn.status}` });
    }

    // ---- Reverse restock ----
    if (saleReturn.restock) {
      for (const item of saleReturn.items) {
        const inventory = await Inventory.findOneAndUpdate(
          { owner: req.user._id, product: item.product, currentStock: { $gte: item.quantity } },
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

        // ✅ Mirror on Product.currentStock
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
          reason: `return cancelled: ${reason}`,
          reference: saleReturn.returnNumber,
          referenceId: saleReturn._id,
          performedBy: req.user ? req.user._id : null,
          location: inventory.location,
        });
      }
    }

    // ---- Reverse customer credit adjustment ----
    if (saleReturn.customer && saleReturn.creditAdjustment > 0) {
      const customer = await Customer.findOne({
        _id: saleReturn.customer,
        owner: req.user._id,
      });

      if (customer) {
        const newBalance = customer.currentBalance + saleReturn.creditAdjustment;

        customer.currentBalance = newBalance;
        customer.lastTransactionAt = new Date();
        await customer.save();

        await CustomerLedger.create({
          owner: req.user._id,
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

    // ---- Reverse cash refund ----
    if (saleReturn.refundAmount > 0 && saleReturn.refundMethod === 'cash') {
      await logCashTransaction({
        owner: req.user._id,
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

// ================================================================
// GET RETURNS BY SALE
// ================================================================
const getReturnsBySale = async (req, res) => {
  try {
    const { saleId } = req.params;

    const sale = await Sale.findOne({
      _id: saleId,
      owner: req.user._id,
    });
    if (!sale) {
      return res.status(404).json({ message: 'Sale not found' });
    }

    const returns = await SaleReturn.find({
      owner: req.user._id,
      sale: saleId,
    })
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
