const BusinessInfo = require('../models/BusinessInfo');

const getBusinessInfo = async (req, res) => {
  try {
    const info = await BusinessInfo.findOne({ owner: req.user._id });
    if (!info) {
      return res.status(404).json({ message: 'Business info not set' });
    }
    return res.json({ business: info });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const upsertBusinessInfo = async (req, res) => {
  try {
    let info = await BusinessInfo.findOne({ owner: req.user._id });

    if (info) {
      info = await BusinessInfo.findOneAndUpdate({ _id: info._id, owner: req.user._id }, req.body, {
        new: true,
        runValidators: true,
      });
      return res.json({ message: 'Business info updated', business: info });
    }

    info = await BusinessInfo.create({ owner: req.user._id, ...req.body });
    return res.status(201).json({
      message: 'Business info created',
      business: info,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = { getBusinessInfo, upsertBusinessInfo };
