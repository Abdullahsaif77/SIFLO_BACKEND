const Brand = require('../models/brand');

const createBrand = async (req, res) => {
  try {
    const { name, description, logo } = req.body;

    if (!name) {
      return res.status(400).json({ message: 'Name is required' });
    }

    const existingBrand = await Brand.findOne({
      owner: req.user._id,
      name,
    });
    if (existingBrand) {
      return res.status(400).json({ message: 'Brand already exists' });
    }

    const newBrand = await Brand.create({
      name,
      description,
      logo,
      owner: req.user._id,
    });

    return res.status(201).json({
      message: 'Brand created successfully',
      brand: newBrand,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Brand name already exists' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const getBrands = async (req, res) => {
  try {
    const { search, status, sort, page = 1, limit = 100 } = req.query;

    const query = { owner: req.user._id };

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }

    if (status) {
      query.status = status;
    }

    const sortBy = sort ? sort.split(',').join(' ') : '-createdAt';

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.max(1, Number(limit));
    const skip = (pageNum - 1) * limitNum;

    const [brands, total] = await Promise.all([
      Brand.find(query).sort(sortBy).skip(skip).limit(limitNum),
      Brand.countDocuments(query),
    ]);

    return res.json({
      message: 'Brands fetched successfully',
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      count: brands.length,
      brands,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getBrand = async (req, res) => {
  try {
    const brand = await Brand.findOne({
      _id: req.params.id,
      owner: req.user._id,
    });

    if (!brand) {
      return res.status(404).json({ message: 'Brand not found' });
    }

    return res.json({ brand });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid brand ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const updateBrand = async (req, res) => {
  try {
    const { name, description, logo } = req.body;

    const updateData = {};
    if (name !== undefined) updateData.name = name;
    if (description !== undefined) updateData.description = description;
    if (logo !== undefined) updateData.logo = logo;

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ message: 'No fields to update' });
    }

    const updatedBrand = await Brand.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id },
      updateData,
      { new: true, runValidators: true }
    );

    if (!updatedBrand) {
      return res.status(404).json({ message: 'Brand not found' });
    }

    return res.json({
      message: 'Brand updated successfully',
      brand: updatedBrand,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Brand name already exists' });
    }
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid brand ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

const deleteBrand = async (req, res) => {
  try {
    const deletedBrand = await Brand.findOneAndDelete({
      _id: req.params.id,
      owner: req.user._id,
    });

    if (!deletedBrand) {
      return res.status(404).json({ message: 'Brand not found' });
    }

    return res.json({
      message: 'Brand deleted successfully',
      brand: deletedBrand,
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(400).json({ message: 'Invalid brand ID' });
    }
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createBrand,
  getBrands,
  getBrand,
  updateBrand,
  deleteBrand,
};
