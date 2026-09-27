const BusinessInfo = require('../models/BusinessInfo');
const CustomerLedger = require('../models/CustomerLedger');
const PurchaseReturn = require('../models/PurchaseReturn');
const SaleReturn = require('../models/SaleReturn');
const SupplierLedger = require('../models/SupplierLedger');
const generatePdf = require('../utils/generatePdf');
const paymentReceiptTemplate = require('../utils/templates/paymentReceiptTemplate');
const refundReceiptTemplate = require('../utils/templates/refundReceiptTemplate');

async function getBalanceBefore(ledger, Model) {
  const prev = await Model.findOne({
    owner: ledger.owner,
    party: ledger.customer || ledger.supplier,
    transactionDate: { $lt: ledger.transactionDate },
  }).sort('-transactionDate');

  if (prev) return prev.balanceAfter;
  return ledger.balanceAfter - (ledger.credit || 0) + (ledger.debit || 0);
}

const getCustomerPaymentReceipt = async (req, res) => {
  try {
    const ledger = await CustomerLedger.findOne({
      _id: req.params.ledgerId,
      owner: req.user._id,
    })
      .populate('customer', 'name phone email')
      .populate('performedBy', 'username');

    if (!ledger) {
      return res.status(404).json({ message: 'Ledger entry not found' });
    }

    // Allow payment entries AND reversal adjustments
    const isPayment = ledger.type === 'payment';
    const isReversal = ledger.type === 'adjustment' && ledger.referenceId != null;

    if (!isPayment && !isReversal) {
      return res.status(400).json({ message: 'Not a payment or reversal entry' });
    }

    const business = await BusinessInfo.findOne({ owner: req.user._id });
    if (!business) {
      return res.status(400).json({ message: 'Business info not set' });
    }

    const prevLedger = await CustomerLedger.findOne({
      owner: req.user._id,
      customer: ledger.customer._id,
      transactionDate: { $lt: ledger.transactionDate },
    }).sort('-transactionDate');

    const enriched = {
      ...ledger.toObject(),
      partyName: ledger.customer?.name || '-',
      balanceBefore: prevLedger
        ? prevLedger.balanceAfter
        : ledger.balanceAfter + (ledger.credit || 0) - (ledger.debit || 0),
      isReversal,
      isPayment,
    };

    const format = req.query.format || 'json';

    if (format === 'pdf') {
      const html = paymentReceiptTemplate({
        business,
        ledger: enriched,
        partyType: 'customer',
      });
      const pdfBuffer = await generatePdf(html);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${ledger.reference}.pdf"`);
      return res.send(pdfBuffer);
    }

    return res.json({ business, ledger: enriched });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getSupplierPaymentReceipt = async (req, res) => {
  try {
    const ledger = await SupplierLedger.findOne({
      _id: req.params.ledgerId,
      owner: req.user._id,
    })
      .populate('supplier', 'name phone email company')
      .populate('performedBy', 'username');

    if (!ledger) {
      return res.status(404).json({ message: 'Payment entry not found' });
    }

    const isPayment = ledger.type === 'payment';
    const isReversal = ledger.type === 'adjustment' && ledger.referenceId != null;

    if (!isPayment && !isReversal) {
      return res.status(400).json({ message: 'Not a payment or reversal entry' });
    }

    const business = await BusinessInfo.findOne({ owner: req.user._id });
    if (!business) {
      return res.status(400).json({ message: 'Business info not set' });
    }

    const prevLedger = await SupplierLedger.findOne({
      owner: req.user._id,
      supplier: ledger.supplier._id,
      transactionDate: { $lt: ledger.transactionDate },
    }).sort('-transactionDate');

    const enriched = {
      ...ledger.toObject(),
      partyName: ledger.supplier?.name || '-',
      balanceBefore: prevLedger
        ? prevLedger.balanceAfter
        : ledger.balanceAfter + ledger.debit - ledger.credit,
    };

    const format = req.query.format || 'json';

    if (format === 'pdf') {
      const html = paymentReceiptTemplate({
        business,
        ledger: enriched,
        partyType: 'supplier',
      });
      const pdfBuffer = await generatePdf(html);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${ledger.reference}.pdf"`);
      return res.send(pdfBuffer);
    }

    return res.json({ business, ledger: enriched });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getSaleRefundReceipt = async (req, res) => {
  try {
    const returnDoc = await SaleReturn.findOne({
      _id: req.params.returnId,
      owner: req.user._id,
    })
      .populate('customer', 'name phone')
      .populate('sale', 'invoiceNumber');

    if (!returnDoc) {
      return res.status(404).json({ message: 'Return not found' });
    }

    const business = await BusinessInfo.findOne({ owner: req.user._id });
    if (!business) {
      return res.status(400).json({ message: 'Business info not set' });
    }

    const format = req.query.format || 'json';

    if (format === 'pdf') {
      const html = refundReceiptTemplate({
        business,
        returnDoc,
        partyType: 'customer',
      });
      const pdfBuffer = await generatePdf(html);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${returnDoc.returnNumber}.pdf"`);
      return res.send(pdfBuffer);
    }

    return res.json({ business, returnDoc });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getPurchaseRefundReceipt = async (req, res) => {
  try {
    const returnDoc = await PurchaseReturn.findOne({
      _id: req.params.returnId,
      owner: req.user._id,
    })
      .populate('supplier', 'name phone company')
      .populate('purchase', 'invoiceNumber');

    if (!returnDoc) {
      return res.status(404).json({ message: 'Return not found' });
    }

    const business = await BusinessInfo.findOne({ owner: req.user._id });
    if (!business) {
      return res.status(400).json({ message: 'Business info not set' });
    }

    const format = req.query.format || 'json';

    if (format === 'pdf') {
      const html = refundReceiptTemplate({
        business,
        returnDoc,
        partyType: 'supplier',
      });
      const pdfBuffer = await generatePdf(html);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${returnDoc.returnNumber}.pdf"`);
      return res.send(pdfBuffer);
    }

    return res.json({ business, returnDoc });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getCustomerPaymentReceipt,
  getSupplierPaymentReceipt,
  getSaleRefundReceipt,
  getPurchaseRefundReceipt,
};
