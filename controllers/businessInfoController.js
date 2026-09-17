const BusinessInfo = require('../models/BusinessInfo');

// GET /api/business
const getBusinessInfo = async (req, res) => {
  try {
    const info = await BusinessInfo.findOne();
    if (!info) {
      return res.status(404).json({ message: 'Business info not set' });
    }
    return res.json({ business: info });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// POST/PUT /api/business
const upsertBusinessInfo = async (req, res) => {
  try {
    let info = await BusinessInfo.findOne();

    if (info) {
      info = await BusinessInfo.findByIdAndUpdate(info._id, req.body, {
        new: true,
        runValidators: true,
      });
      return res.json({ message: 'Business info updated', business: info });
    }

    info = await BusinessInfo.create(req.body);
    return res.status(201).json({
      message: 'Business info created',
      business: info,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = { getBusinessInfo, upsertBusinessInfo };
