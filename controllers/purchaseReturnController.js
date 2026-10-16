const CashSession = require('../models/CashSession');
const CashTransaction = require('../models/CashTransaction');
const Inventory = require('../models/Inventory');
const Purchase = require('../models/Purchase');
const PurchaseReturn = require('../models/PurchaseReturn');
const StockMovement = require('../models/StockMovement');
const Supplier = require('../models/Supplier');
const SupplierLedger = require('../models/SupplierLedger');
const getNextPurchaseReturnNumber = require('../utils/getNextPurchaseReturnNumber');

const createPurchaseReturn = async (req, res) => {
  try {
    const {
      purchaseId,
      items,
      reason = '',
      notes = '',
      refundMethod = 'credit_note',
      restock = false,
    } = req.body;

    if (!purchaseId) {
      return res.status(400).json({ message: 'purchaseId is required' });
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'At least one item is required' });
    }

    const purchase = await Purchase.findOne({
      _id: purchaseId,
      owner: req.user._id,
    });
    if (!purchase) {
      return res.status(404).json({ message: 'Purchase not found' });
    }

    if (purchase.status === 'cancelled') {
      return res.status(400).json({ message: 'Cannot return items from a cancelled purchase' });
    }

    const priorReturns = await PurchaseReturn.find({
      owner: req.user._id,
      purchase: purchaseId,
      status: 'completed',
    });

    const alreadyReturned = {};
    for (const r of priorReturns) {
      for (const it of r.items) {
        const key = it.product.toString();
        alreadyReturned[key] = (alreadyReturned[key] || 0) + it.quantity;
      }
    }

    const preparedItems = [];

    for (const item of items) {
      const purchaseItem = purchase.items.find(
        pi => pi.product.toString() === item.product.toString()
      );

      if (!purchaseItem) {
        return res.status(400).json({
          message: `Product ${item.product} was not part of this purchase`,
        });
      }

      const returned = alreadyReturned[item.product.toString()] || 0;
      const availableToReturn = purchaseItem.quantity - returned;

      if (item.quantity <= 0) {
        return res.status(400).json({
          message: `Invalid return quantity for ${purchaseItem.name}`,
        });
      }

      if (item.quantity > availableToReturn) {
        return res.status(400).json({
          message: `Cannot return ${item.quantity} of ${purchaseItem.name}. Only ${availableToReturn} available.`,
        });
      }

      const lineSubtotal = item.quantity * purchaseItem.price;

      preparedItems.push({
        product: purchaseItem.product,
        name: purchaseItem.name,
        sku: purchaseItem.sku,
        quantity: item.quantity,
        price: purchaseItem.price,
        subtotal: lineSubtotal,
      });
    }

    const totalReturnAmount = preparedItems.reduce((sum, i) => sum + i.subtotal, 0);

    let creditAdjustment = 0;
    let cashRefundReceived = 0;

    if (purchase.remainingAmount > 0) {
      creditAdjustment = Math.min(totalReturnAmount, purchase.remainingAmount);
      cashRefundReceived = totalReturnAmount - creditAdjustment;
    } else {
      cashRefundReceived = totalReturnAmount;
    }

    const returnNumber = await getNextPurchaseReturnNumber(req.user._id);

    const purchaseReturn = await PurchaseReturn.create({
      owner: req.user._id,
      returnNumber,
      purchase: purchase._id,
      invoiceNumber: purchase.invoiceNumber,
      supplier: purchase.supplier,
      supplierName: purchase.supplierName,
      supplierPhone: purchase.supplierPhone,
      items: preparedItems,
      totalReturnAmount,
      creditAdjustment,
      cashRefundReceived,
      refundMethod,
      reason,
      notes,
      restock,
      performedBy: req.user ? req.user._id : null,
    });

    if (!restock) {
      for (const item of preparedItems) {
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
            message: `Insufficient stock to return ${item.name}. Cannot return ${item.quantity}.`,
          });
        }

        await StockMovement.create({
          owner: req.user._id,
          product: item.product,
          type: 'decrease',
          quantity: item.quantity,
          previousStock: inventory.currentStock + item.quantity,
          newStock: inventory.currentStock,
          reason: 'purchase return to supplier',
          reference: returnNumber,
          referenceId: purchaseReturn._id,
          performedBy: req.user ? req.user._id : null,
          location: inventory.location,
        });
      }
    } else {
      for (const item of preparedItems) {
        const inventory = await Inventory.findOneAndUpdate(
          { owner: req.user._id, product: item.product },
          {
            $inc: { currentStock: item.quantity },
            $set: { lastMovementAt: new Date() },
          },
          { new: true }
        );

        if (inventory) {
          await StockMovement.create({
            owner: req.user._id,
            product: item.product,
            type: 'increase',
            quantity: item.quantity,
            previousStock: inventory.currentStock - item.quantity,
            newStock: inventory.currentStock,
            reason: 'purchase return restocked',
            reference: returnNumber,
            referenceId: purchaseReturn._id,
            performedBy: req.user ? req.user._id : null,
            location: inventory.location,
          });
        }
      }
    }

    if (creditAdjustment > 0) {
      const supplier = await Supplier.findOne({
        _id: purchase.supplier,
        owner: req.user._id,
      });

      if (supplier) {
        const newBalance = supplier.currentBalance - creditAdjustment;

        supplier.currentBalance = newBalance;
        supplier.lastTransactionAt = new Date();
        await supplier.save();

        await SupplierLedger.create({
          owner: req.user._id,
          supplier: supplier._id,
          type: 'return',
          debit: creditAdjustment,
          credit: 0,
          balanceAfter: newBalance,
          reference: returnNumber,
          referenceId: purchaseReturn._id,
          description: `Purchase return ${returnNumber} for ${purchase.invoiceNumber}`,
          performedBy: req.user ? req.user._id : null,
        });
      }
    }

    if (cashRefundReceived > 0 && refundMethod === 'cash') {
      const openSession = await CashSession.findOne({
        owner: req.user._id,
        status: 'open',
      });
      if (openSession) {
        const newBalance = openSession.expectedCash + cashRefundReceived;
        await CashTransaction.create({
          owner: req.user._id,
          type: 'adjustment_in',
          direction: 'in',
          amount: cashRefundReceived,
          balanceAfter: newBalance,
          session: openSession._id,
          reference: returnNumber,
          referenceId: purchaseReturn._id,
          description: `Cash refund received for ${returnNumber}`,
          performedBy: req.user ? req.user._id : null,
        });
        openSession.expectedCash = newBalance;
        openSession.totalAdjustmentsIn += cashRefundReceived;
        await openSession.save();
      }
    }

    return res.status(201).json({
      message: 'Purchase return created successfully',
      purchaseReturn,
      summary: {
        totalReturnAmount,
        creditAdjustment,
        cashRefundReceived,
        refundMethod,
        restock,
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Return number conflict, try again' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const getPurchaseReturns = async (req, res) => {
  try {
    const {
      purchase,
      supplier,
      status,
      refundMethod,
      from,
      to,
      sort,
      page = 1,
      limit = 100,
    } = req.query;

    const query = { owner: req.user._id };
    if (purchase) query.purchase = purchase;
    if (supplier) query.supplier = supplier;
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
      PurchaseReturn.find(query)
        .populate('purchase', 'invoiceNumber grandTotal')
        .populate('supplier', 'name phone company')
        .populate('performedBy', 'username email')
        .sort(sortBy)
        .skip(skip)
        .limit(limitNum),
      PurchaseReturn.countDocuments(query),
    ]);

    const totalReturned = returns.reduce((sum, r) => sum + r.totalReturnAmount, 0);

    return res.json({
      message: 'Purchase returns fetched successfully',
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      count: returns.length,
      totalReturned,
      returns,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getPurchaseReturn = async (req, res) => {
  try {
    const purchaseReturn = await PurchaseReturn.findOne({
      _id: req.params.id,
      owner: req.user._id,
    })
      .populate('purchase', 'invoiceNumber grandTotal paidAmount remainingAmount createdAt')
      .populate('supplier', 'name phone email address company')
      .populate('performedBy', 'username email');

    if (!purchaseReturn) {
      return res.status(404).json({ message: 'Purchase return not found' });
    }

    return res.json({ purchaseReturn });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid return ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const searchPurchaseReturns = async (req, res) => {
  try {
    const { q } = req.query;

    if (!q) {
      return res.status(400).json({ message: "Search query 'q' is required" });
    }

    const returns = await PurchaseReturn.find({
      owner: req.user._id,
      $or: [
        { returnNumber: { $regex: q, $options: 'i' } },
        { invoiceNumber: { $regex: q, $options: 'i' } },
        { supplierName: { $regex: q, $options: 'i' } },
        { supplierPhone: { $regex: q, $options: 'i' } },
      ],
    })
      .populate('purchase', 'invoiceNumber')
      .populate('supplier', 'name phone')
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

const cancelPurchaseReturn = async (req, res) => {
  try {
    const { reason = '' } = req.body;

    const purchaseReturn = await PurchaseReturn.findOne({
      _id: req.params.id,
      owner: req.user._id,
    });
    if (!purchaseReturn) {
      return res.status(404).json({ message: 'Purchase return not found' });
    }

    if (purchaseReturn.status !== 'completed') {
      return res.status(400).json({
        message: `Return is already ${purchaseReturn.status}`,
      });
    }

    if (purchaseReturn.restock) {
      for (const item of purchaseReturn.items) {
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

        await StockMovement.create({
          owner: req.user._id,
          product: item.product,
          type: 'decrease',
          quantity: item.quantity,
          previousStock: inventory.currentStock + item.quantity,
          newStock: inventory.currentStock,
          reason: `purchase return cancelled: ${reason}`,
          reference: purchaseReturn.returnNumber,
          referenceId: purchaseReturn._id,
          performedBy: req.user ? req.user._id : null,
          location: inventory.location,
        });
      }
    } else {
      for (const item of purchaseReturn.items) {
        const inventory = await Inventory.findOneAndUpdate(
          { owner: req.user._id, product: item.product },
          {
            $inc: { currentStock: item.quantity },
            $set: { lastMovementAt: new Date() },
          },
          { new: true }
        );

        if (inventory) {
          await StockMovement.create({
            owner: req.user._id,
            product: item.product,
            type: 'increase',
            quantity: item.quantity,
            previousStock: inventory.currentStock - item.quantity,
            newStock: inventory.currentStock,
            reason: `purchase return cancelled: ${reason}`,
            reference: purchaseReturn.returnNumber,
            referenceId: purchaseReturn._id,
            performedBy: req.user ? req.user._id : null,
            location: inventory.location,
          });
        }
      }
    }

    if (purchaseReturn.creditAdjustment > 0) {
      const supplier = await Supplier.findOne({
        _id: purchaseReturn.supplier,
        owner: req.user._id,
      });

      if (supplier) {
        const newBalance = supplier.currentBalance + purchaseReturn.creditAdjustment;

        supplier.currentBalance = newBalance;
        supplier.lastTransactionAt = new Date();
        await supplier.save();

        await SupplierLedger.create({
          owner: req.user._id,
          supplier: supplier._id,
          type: 'adjustment',
          debit: 0,
          credit: purchaseReturn.creditAdjustment,
          balanceAfter: newBalance,
          reference: purchaseReturn.returnNumber,
          referenceId: purchaseReturn._id,
          description: `Cancelled purchase return ${purchaseReturn.returnNumber}: ${reason}`,
          performedBy: req.user ? req.user._id : null,
        });
      }
    }

    if (purchaseReturn.cashRefundReceived > 0 && purchaseReturn.refundMethod === 'cash') {
      const openSession = await CashSession.findOne({
        owner: req.user._id,
        status: 'open',
      });
      if (openSession) {
        const newBalance = openSession.expectedCash - purchaseReturn.cashRefundReceived;

        if (newBalance >= 0) {
          await CashTransaction.create({
            owner: req.user._id,
            type: 'adjustment_out',
            direction: 'out',
            amount: purchaseReturn.cashRefundReceived,
            balanceAfter: newBalance,
            session: openSession._id,
            reference: purchaseReturn.returnNumber,
            referenceId: purchaseReturn._id,
            description: `Cancelled purchase return ${purchaseReturn.returnNumber}`,
            performedBy: req.user ? req.user._id : null,
          });
          openSession.expectedCash = newBalance;
          openSession.totalAdjustmentsOut += purchaseReturn.cashRefundReceived;
          await openSession.save();
        }
      }
    }

    purchaseReturn.status = 'cancelled';
    purchaseReturn.notes = purchaseReturn.notes
      ? `${purchaseReturn.notes} | Cancelled: ${reason}`
      : `Cancelled: ${reason}`;
    await purchaseReturn.save();

    return res.json({
      message: 'Purchase return cancelled successfully',
      purchaseReturn,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid return ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const getReturnsByPurchase = async (req, res) => {
  try {
    const { purchaseId } = req.params;

    const purchase = await Purchase.findOne({
      _id: purchaseId,
      owner: req.user._id,
    });
    if (!purchase) {
      return res.status(404).json({ message: 'Purchase not found' });
    }

    const returns = await PurchaseReturn.find({
      owner: req.user._id,
      purchase: purchaseId,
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

    const returnableItems = purchase.items.map(item => {
      const returned = alreadyReturned[item.product.toString()] || 0;
      return {
        product: item.product,
        name: item.name,
        sku: item.sku,
        purchasedQuantity: item.quantity,
        returnedQuantity: returned,
        availableToReturn: item.quantity - returned,
        price: item.price,
      };
    });

    return res.json({
      message: 'Purchase returns fetched',
      purchase: {
        id: purchase._id,
        invoiceNumber: purchase.invoiceNumber,
        grandTotal: purchase.grandTotal,
      },
      returnableItems,
      returns,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid purchase ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createPurchaseReturn,
  getPurchaseReturns,
  getPurchaseReturn,
  searchPurchaseReturns,
  cancelPurchaseReturn,
  getReturnsByPurchase,
};
