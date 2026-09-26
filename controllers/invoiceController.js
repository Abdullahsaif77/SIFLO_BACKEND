const BusinessInfo = require('../models/BusinessInfo');
const Purchase = require('../models/Purchase');
const Sale = require('../models/Sale');
const generatePdf = require('../utils/generatePdf');
const purchaseInvoiceTemplate = require('../utils/templates/purchaseInvoiceTemplate');
const saleInvoiceTemplate = require('../utils/templates/saleInvoiceTemplate');

const getSaleInvoice = async (req, res) => {
  try {
    const sale = await Sale.findOne({
      _id: req.params.saleId,
      owner: req.user._id,
    })
      .populate('customer', 'name phone email address')
      .populate('cashier', 'username');

    if (!sale) {
      return res.status(404).json({ message: 'Sale not found' });
    }

    const business = await BusinessInfo.findOne({ owner: req.user._id });
    if (!business) {
      return res.status(400).json({ message: 'Business info not set' });
    }

    const format = req.query.format || 'json';

    if (format === 'pdf') {
      const html = saleInvoiceTemplate({ business, sale });
      const pdfBuffer = Buffer.from(await generatePdf(html));
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${sale.invoiceNumber}.pdf"`);
      return res.send(pdfBuffer);
    }

    return res.json({ business, sale });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getPurchaseInvoice = async (req, res) => {
  try {
    const purchase = await Purchase.findOne({
      _id: req.params.purchaseId,
      owner: req.user._id,
    })
      .populate('supplier', 'name phone email address company')
      .populate('createdBy', 'username');

    if (!purchase) {
      return res.status(404).json({ message: 'Purchase not found' });
    }

    const business = await BusinessInfo.findOne({ owner: req.user._id });
    if (!business) {
      return res.status(400).json({ message: 'Business info not set' });
    }

    const format = req.query.format || 'json';

    if (format === 'pdf') {
      const html = purchaseInvoiceTemplate({ business, purchase });
      const pdfBuffer = Buffer.from(await generatePdf(html));
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${purchase.invoiceNumber}.pdf"`);
      return res.send(pdfBuffer);
    }

    return res.json({ business, purchase });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = { getSaleInvoice, getPurchaseInvoice };
