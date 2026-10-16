const CashSession = require('../models/CashSession');
const CashTransaction = require('../models/CashTransaction');
const Customer = require('../models/Customer');
const CustomerLedger = require('../models/CustomerLedger');
const getNextPaymentNumber = require('../utils/getNextPaymentNumber');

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
    transactionDate: new Date(), // ✅ explicit server time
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
    transactionDate: new Date(), // ✅ explicit server time
  });

  await CashSession.findOneAndUpdate(
    { _id: session._id, owner: ownerId },
    { expectedCash: newBalance }
  );

  return tx;
}

// ================================================================
// CREATE CUSTOMER
// ================================================================
const createCustomer = async (req, res) => {
  try {
    const { name, phone, email, address, notes, openingBalance, creditLimit, customerType } =
      req.body;

    if (!name || !phone) {
      return res.status(400).json({ message: 'Name and phone are required' });
    }

    const existingCustomer = await Customer.findOne({
      owner: req.user._id,
      phone,
    });
    if (existingCustomer) {
      return res.status(409).json({ message: 'Customer with this phone already exists' });
    }

    const opening = Number(openingBalance) || 0;

    const customer = await Customer.create({
      owner: req.user._id,
      name,
      phone,
      email,
      address,
      notes,
      openingBalance: opening,
      currentBalance: opening,
      creditLimit,
      customerType,
    });

    if (opening !== 0) {
      await CustomerLedger.create({
        owner: req.user._id,
        customer: customer._id,
        type: 'opening',
        debit: opening > 0 ? opening : 0,
        credit: opening < 0 ? Math.abs(opening) : 0,
        balanceAfter: opening,
        description: 'Opening balance',
        performedBy: req.user._id,
        transactionDate: new Date(), // ✅ explicit server time
      });
    }

    return res.status(201).json({
      message: 'Customer created successfully',
      customer,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Customer already exists' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ================================================================
// GET / SEARCH / UPDATE / DELETE  (all unchanged)
// ================================================================
const getCustomers = async (req, res) => {
  try {
    const { search, status, customerType, sort, page = 1, limit = 100 } = req.query;

    const query = { owner: req.user._id };

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ];
    }

    if (status) query.status = status;
    if (customerType) query.customerType = customerType;

    const sortBy = sort ? sort.split(',').join(' ') : '-createdAt';

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const [customers, total] = await Promise.all([
      Customer.find(query).sort(sortBy).skip(skip).limit(limitNum),
      Customer.countDocuments(query),
    ]);

    return res.json({
      message: 'Customers fetched successfully',
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      count: customers.length,
      customers,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getCustomer = async (req, res) => {
  try {
    const customer = await Customer.findOne({
      _id: req.params.id,
      owner: req.user._id,
    });

    if (!customer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    return res.json({ customer });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid customer ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const updateCustomer = async (req, res) => {
  try {
    const { name, phone, email, address, notes, creditLimit, customerType, openingBalance } =
      req.body;

    const updateData = {};
    if (name !== undefined) updateData.name = name;
    if (phone !== undefined) updateData.phone = phone;
    if (email !== undefined) updateData.email = email;
    if (address !== undefined) updateData.address = address;
    if (notes !== undefined) updateData.notes = notes;
    if (creditLimit !== undefined) updateData.creditLimit = creditLimit;
    if (customerType !== undefined) updateData.customerType = customerType;
    if (openingBalance !== undefined) updateData.openingBalance = openingBalance;

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ message: 'No fields to update' });
    }

    const updatedCustomer = await Customer.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      updateData,
      { new: true, runValidators: true }
    );

    if (!updatedCustomer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    return res.json({
      message: 'Customer updated successfully',
      customer: updatedCustomer,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Phone number already in use' });
    }
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid customer ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const deleteCustomer = async (req, res) => {
  try {
    const deletedCustomer = await Customer.findOneAndDelete({
      _id: req.params.id,
      owner: req.user._id,
    });

    if (!deletedCustomer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    return res.json({
      message: 'Customer deleted successfully',
      customer: deletedCustomer,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid customer ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const deactivateCustomer = async (req, res) => {
  try {
    const customer = await Customer.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      { status: 'inactive' },
      { new: true }
    );

    if (!customer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    return res.json({ message: 'Customer deactivated successfully', customer });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid customer ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const activateCustomer = async (req, res) => {
  try {
    const customer = await Customer.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      { status: 'active' },
      { new: true }
    );

    if (!customer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    return res.json({ message: 'Customer activated successfully', customer });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid customer ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const searchCustomers = async (req, res) => {
  try {
    const { q } = req.query;

    if (!q) {
      return res.status(400).json({ message: "Search query 'q' is required" });
    }

    const customers = await Customer.find({
      owner: req.user._id,
      $or: [
        { name: { $regex: q, $options: 'i' } },
        { phone: { $regex: q, $options: 'i' } },
        { email: { $regex: q, $options: 'i' } },
      ],
    }).limit(20);

    return res.json({ count: customers.length, customers });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ================================================================
// CUSTOMER PAYMENT — record a payment + cash-in if method is cash
// ================================================================
const customerPayments = async (req, res) => {
  try {
    const {
      customerId,
      amount,
      paymentMethod = 'cash',
      reference = '',
      description = '',
    } = req.body;

    if (!customerId || !amount) {
      return res.status(400).json({ message: 'customerId and amount are required' });
    }

    if (amount <= 0) {
      return res.status(400).json({ message: 'Payment amount must be positive' });
    }

    const customer = await Customer.findOne({
      _id: customerId,
      owner: req.user._id,
    });
    if (!customer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    if (amount > customer.currentBalance) {
      return res.status(400).json({
        message: `Payment exceeds outstanding balance (${customer.currentBalance})`,
      });
    }

    const newBalance = customer.currentBalance - amount;
    // ✅ One timestamp captured once, reused everywhere. Never re-parsed,
    //    never client-influenced, never the schema default.
    const now = new Date();

    customer.currentBalance = newBalance;
    customer.lastTransactionAt = now;
    await customer.save();

    const paymentNumber = reference || (await getNextPaymentNumber(req.user._id));

    const ledgerEntry = await CustomerLedger.create({
      owner: req.user._id,
      customer: customer._id,
      type: 'payment',
      debit: 0,
      credit: amount,
      balanceAfter: newBalance,
      reference: paymentNumber,
      referenceId: null,
      description: description || `Customer payment ${paymentNumber}`,
      paymentMethod,
      performedBy: req.user._id,
      transactionDate: now, // ✅ explicit — bypasses any schema default
    });

    // ---- Cash session integration ----
    if (paymentMethod === 'cash') {
      await recordCashIn({
        ownerId: req.user._id,
        amount: Number(amount),
        type: 'customer_payment',
        reference: paymentNumber,
        referenceId: ledgerEntry._id,
        description: description || `Customer payment ${paymentNumber}`,
        paymentMethod,
        userId: req.user._id,
      });
    }

    return res.status(201).json({
      message: 'Payment recorded successfully',
      paymentNumber,
      previousBalance: customer.currentBalance + amount,
      newBalance,
      payment: amount,
      ledgerEntry,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid customer ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ================================================================
// UNDO CUSTOMER PAYMENT — reverse the ledger entry + cash-out
// ================================================================
const undoCustomerPayment = async (req, res) => {
  try {
    const paymentId = req.params.paymentId;

    const payment = await CustomerLedger.findOne({
      _id: paymentId,
      owner: req.user._id,
    });
    if (!payment) {
      return res.status(404).json({ message: 'Payment entry not found' });
    }

    if (payment.type !== 'payment') {
      return res.status(400).json({ message: `Cannot undo a "${payment.type}" entry` });
    }

    const customer = await Customer.findOne({
      _id: payment.customer,
      owner: req.user._id,
    });
    if (!customer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    const now = new Date();

    customer.currentBalance += payment.credit;
    customer.lastTransactionAt = now;
    await customer.save();

    await CustomerLedger.create({
      owner: req.user._id,
      customer: customer._id,
      type: 'adjustment',
      debit: payment.credit,
      credit: 0,
      balanceAfter: customer.currentBalance,
      reference: payment.reference,
      referenceId: payment._id,
      description: `Undo payment ${payment.reference}`,
      paymentMethod: payment.paymentMethod,
      performedBy: req.user._id,
      transactionDate: now, // ✅ explicit — matches payment time logic
    });

    // ---- Cash session integration ----
    if (payment.paymentMethod === 'cash') {
      await recordCashOut({
        ownerId: req.user._id,
        amount: Number(payment.credit),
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
      newBalance: customer.currentBalance,
      reversedAmount: payment.credit,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid payment ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// ================================================================
// READ-ONLY QUERIES (unchanged)
// ================================================================
const getCustomerPaymentHistory = async (req, res) => {
  try {
    const { customerId } = req.params;
    const { paymentMethod, from, to, page = 1, limit = 20 } = req.query;

    const query = {
      owner: req.user._id,
      customer: customerId,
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
      CustomerLedger.find(query)
        .populate('performedBy', 'username email')
        .sort('-transactionDate')
        .skip(skip)
        .limit(limitNum)
        .lean(),
      CustomerLedger.countDocuments(query),
    ]);

    const payments = raw.map(p => ({
      _id: p._id,
      customer: p.customer,
      type: p.type,
      direction: p.credit > 0 ? 'credit' : 'debit',
      amount: p.credit > 0 ? p.credit : p.debit,
      debit: p.debit,
      credit: p.credit,
      balanceAfter: p.balanceAfter,
      reference: p.reference,
      description: p.description,
      paymentMethod: p.paymentMethod,
      performedBy: p.performedBy,
      paymentDate: p.transactionDate,
      transactionDate: p.transactionDate,
      createdAt: p.createdAt,
    }));

    const totalAmount = payments.reduce((sum, p) => sum + (p.amount || 0), 0);

    return res.json({
      message: 'Customer payments fetched',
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
      return res.status(400).json({ message: 'Invalid customer ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const getCustomerLedger = async (req, res) => {
  try {
    const { customerId } = req.params;
    const { type, from, to, sort, page = 1, limit = 30 } = req.query;

    const customer = await Customer.findOne({
      _id: customerId,
      owner: req.user._id,
    });
    if (!customer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    const query = { owner: req.user._id, customer: customerId };
    if (type) query.type = type;

    if (from || to) {
      query.transactionDate = {};
      if (from) query.transactionDate.$gte = new Date(from);
      if (to) query.transactionDate.$lte = new Date(to);
    }

    const sortBy = sort ? sort.split(',').join(' ') : '-transactionDate';

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const [raw, total] = await Promise.all([
      CustomerLedger.find(query)
        .populate('performedBy', 'username email')
        .sort(sortBy)
        .skip(skip)
        .limit(limitNum)
        .lean(),
      CustomerLedger.countDocuments(query),
    ]);

    const entries = raw.map(e => ({
      _id: e._id,
      customer: e.customer,
      type: e.type,
      direction: e.debit > 0 ? 'debit' : 'credit',
      amount: e.debit > 0 ? e.debit : e.credit,
      debit: e.debit,
      credit: e.credit,
      balanceAfter: e.balanceAfter,
      reference: e.reference,
      description: e.description,
      paymentMethod: e.paymentMethod,
      performedBy: e.performedBy,
      transactionDate: e.transactionDate,
      createdAt: e.createdAt,
    }));

    return res.json({
      message: 'Customer ledger fetched',
      customer: {
        id: customer._id,
        name: customer.name,
        phone: customer.phone,
        currentBalance: customer.currentBalance,
      },
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      count: entries.length,
      entries,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid customer ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const getCustomerStatement = async (req, res) => {
  try {
    const { customerId } = req.params;
    const { from, to } = req.query;

    const customer = await Customer.findOne({
      _id: customerId,
      owner: req.user._id,
    });
    if (!customer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    const query = { owner: req.user._id, customer: customerId };

    if (from || to) {
      query.transactionDate = {};
      if (from) query.transactionDate.$gte = new Date(from);
      if (to) query.transactionDate.$lte = new Date(to);
    }

    const raw = await CustomerLedger.find(query)
      .populate('performedBy', 'username')
      .sort({ transactionDate: 1 })
      .lean();

    const totalDebit = raw.reduce((sum, e) => sum + (e.debit || 0), 0);
    const totalCredit = raw.reduce((sum, e) => sum + (e.credit || 0), 0);

    const openingBalance = raw.length ? raw[0].balanceAfter - raw[0].debit + raw[0].credit : 0;
    const closingBalance = raw.length ? raw[raw.length - 1].balanceAfter : customer.currentBalance;

    const entries = raw.map(e => ({
      _id: e._id,
      customer: e.customer,
      type: e.type,
      direction: e.debit > 0 ? 'debit' : 'credit',
      amount: e.debit > 0 ? e.debit : e.credit,
      debit: e.debit,
      credit: e.credit,
      balanceAfter: e.balanceAfter,
      reference: e.reference,
      description: e.description,
      paymentMethod: e.paymentMethod,
      performedBy: e.performedBy,
      transactionDate: e.transactionDate,
      createdAt: e.createdAt,
    }));

    return res.json({
      message: 'Customer statement fetched',
      customer: {
        id: customer._id,
        name: customer.name,
        phone: customer.phone,
        email: customer.email,
        address: customer.address,
      },
      from: from || null,
      to: to || null,
      openingBalance,
      totalDebit,
      totalCredit,
      closingBalance,
      currentBalance: customer.currentBalance,
      count: entries.length,
      entries,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid customer ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const getCustomerOutstanding = async (req, res) => {
  try {
    const { customerId } = req.params;

    const customer = await Customer.findOne({
      _id: customerId,
      owner: req.user._id,
    });
    if (!customer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    return res.json({
      customerId: customer._id,
      name: customer.name,
      phone: customer.phone,
      currentBalance: customer.currentBalance,
      outstanding: customer.currentBalance > 0 ? customer.currentBalance : 0,
      advance: customer.currentBalance < 0 ? Math.abs(customer.currentBalance) : 0,
      creditLimit: customer.creditLimit,
      isOverCreditLimit: customer.creditLimit > 0 && customer.currentBalance > customer.creditLimit,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid customer ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const getCustomerLedgerSummary = async (req, res) => {
  try {
    const { customerId } = req.params;

    const customer = await Customer.findOne({
      _id: customerId,
      owner: req.user._id,
    });
    if (!customer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    const result = await CustomerLedger.aggregate([
      { $match: { owner: req.user._id, customer: customer._id } },
      {
        $group: {
          _id: null,
          totalDebit: { $sum: '$debit' },
          totalCredit: { $sum: '$credit' },
          totalSales: {
            $sum: { $cond: [{ $eq: ['$type', 'sale'] }, '$debit', 0] },
          },
          totalPayments: {
            $sum: { $cond: [{ $eq: ['$type', 'payment'] }, '$credit', 0] },
          },
          totalReturns: {
            $sum: { $cond: [{ $eq: ['$type', 'return'] }, '$credit', 0] },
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
          totalSales: 1,
          totalPayments: 1,
          totalReturns: 1,
          totalAdjustments: 1,
          entries: 1,
          netChange: { $subtract: ['$totalDebit', '$totalCredit'] },
        },
      },
    ]);

    const summary = result[0] || {
      totalDebit: 0,
      totalCredit: 0,
      totalSales: 0,
      totalPayments: 0,
      totalReturns: 0,
      totalAdjustments: 0,
      entries: 0,
      netChange: 0,
    };

    return res.json({
      customerId: customer._id,
      name: customer.name,
      openingBalance: customer.openingBalance,
      currentBalance: customer.currentBalance,
      ...summary,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid customer ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const getCustomerBalanceHistory = async (req, res) => {
  try {
    const { customerId } = req.params;
    const { from, to } = req.query;

    const customer = await Customer.findOne({
      _id: customerId,
      owner: req.user._id,
    });
    if (!customer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    const query = { owner: req.user._id, customer: customerId };
    if (from || to) {
      query.transactionDate = {};
      if (from) query.transactionDate.$gte = new Date(from);
      if (to) query.transactionDate.$lte = new Date(to);
    }

    const raw = await CustomerLedger.find(query).sort({ transactionDate: 1 }).lean();

    const points = raw.map(e => ({
      date: e.transactionDate,
      type: e.type,
      direction: e.debit > 0 ? 'debit' : 'credit',
      amount: e.debit > 0 ? e.debit : e.credit,
      debit: e.debit,
      credit: e.credit,
      balance: e.balanceAfter,
    }));

    const history = points.map(p => ({ date: p.date, balance: p.balance }));

    return res.json({
      customerId: customer._id,
      name: customer.name,
      from: from || null,
      to: to || null,
      openingBalance: customer.openingBalance,
      currentBalance: customer.currentBalance,
      history,
      points,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid customer ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createCustomer,
  getCustomers,
  getCustomer,
  updateCustomer,
  deleteCustomer,
  deactivateCustomer,
  activateCustomer,
  searchCustomers,
  customerPayments,
  undoCustomerPayment,
  getCustomerPaymentHistory,
  getCustomerLedger,
  getCustomerStatement,
  getCustomerOutstanding,
  getCustomerLedgerSummary,
  getCustomerBalanceHistory,
};
