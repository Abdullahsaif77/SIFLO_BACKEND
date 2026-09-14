const Customer = require('../models/Customer');

const createCustomer = async (req, res) => {
  try {
    const { name, phone, email, address, notes, openingBalance, creditLimit, customerType } =
      req.body;

    if (!name || !phone) {
      return res.status(400).json({ message: 'Name and phone are required' });
    }

    const existingCustomer = await Customer.findOne({ phone });
    if (existingCustomer) {
      return res.status(409).json({ message: 'Customer with this phone already exists' });
    }

    const opening = Number(openingBalance) || 0;

    const customer = await Customer.create({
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

const getCustomers = async (req, res) => {
  try {
    const { search, status, customerType, sort, page = 1, limit = 10 } = req.query;

    const query = {};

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
    const customer = await Customer.findById(req.params.id);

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

    const updatedCustomer = await Customer.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true,
    });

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
    const deletedCustomer = await Customer.findByIdAndDelete(req.params.id);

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
    const customer = await Customer.findByIdAndUpdate(
      req.params.id,
      { status: 'inactive' },
      { new: true }
    );

    if (!customer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    return res.json({
      message: 'Customer deactivated successfully',
      customer,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid customer ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const activateCustomer = async (req, res) => {
  try {
    const customer = await Customer.findByIdAndUpdate(
      req.params.id,
      { status: 'active' },
      { new: true }
    );

    if (!customer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    return res.json({
      message: 'Customer activated successfully',
      customer,
    });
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
      $or: [
        { name: { $regex: q, $options: 'i' } },
        { phone: { $regex: q, $options: 'i' } },
        { email: { $regex: q, $options: 'i' } },
      ],
    }).limit(20);

    return res.json({
      count: customers.length,
      customers,
    });
  } catch (error) {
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
};
