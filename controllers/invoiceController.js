const BusinessInfo = require('../models/BusinessInfo');
const Purchase = require('../models/Purchase');
const Sale = require('../models/Sale');
const generatePdf = require('../utils/generatePdf');
const purchaseInvoiceTemplate = require('../utils/templates/purchaseInvoiceTemplate');
const saleInvoiceTemplate = require('../utils/templates/saleInvoiceTemplate');

// ─────────────────────────────────────────────
// GET SALE INVOICE (JSON or PDF)
// GET /api/invoices/sale/:saleId?format=pdf
// ─────────────────────────────────────────────
const getSaleInvoice = async (req, res) => {
  try {
    const sale = await Sale.findById(req.params.saleId)
      .populate('customer', 'name phone email address')
      .populate('cashier', 'username');

    if (!sale) {
      return res.status(404).json({ message: 'Sale not found' });
    }

    const business = await BusinessInfo.findOne();
    if (!business) {
      return res.status(400).json({ message: 'Business info not set' });
    }

    const format = req.query.format || 'json';

    if (format === 'pdf') {
      const html = saleInvoiceTemplate({ business, sale });
      const pdfBuffer = await generatePdf(html);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${sale.invoiceNumber}.pdf"`);
      return res.send(pdfBuffer);
    }

    return res.json({ business, sale });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// ─────────────────────────────────────────────
// GET PURCHASE INVOICE
// GET /api/invoices/purchase/:purchaseId?format=pdf
// ─────────────────────────────────────────────
const getPurchaseInvoice = async (req, res) => {
  try {
    const purchase = await Purchase.findById(req.params.purchaseId)
      .populate('supplier', 'name phone email address company')
      .populate('createdBy', 'username');

    if (!purchase) {
      return res.status(404).json({ message: 'Purchase not found' });
    }

    const business = await BusinessInfo.findOne();
    if (!business) {
      return res.status(400).json({ message: 'Business info not set' });
    }

    const format = req.query.format || 'json';

    if (format === 'pdf') {
      const html = purchaseInvoiceTemplate({ business, purchase });
      const pdfBuffer = await generatePdf(html);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${purchase.invoiceNumber}.pdf"`);
      return res.send(pdfBuffer);
    }

    return res.json({ business, purchase });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = { getSaleInvoice, getPurchaseInvoice };
