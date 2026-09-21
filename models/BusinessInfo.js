const mongoose = require('mongoose');

const businessInfoSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    legalName: { type: String, trim: true, default: '' },
    logo: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    website: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: '' },
    country: { type: String, trim: true, default: '' },
    postalCode: { type: String, trim: true, default: '' },
    taxNumber: { type: String, trim: true, default: '' },
    taxLabel: { type: String, trim: true, default: 'Tax No' },
    currency: { type: String, trim: true, uppercase: true, default: 'PKR' },
    currencySymbol: { type: String, trim: true, default: 'Rs.' },
    invoiceFooter: {
      type: String,
      trim: true,
      default: 'Thank you for your business!',
    },
    invoiceNotes: { type: String, trim: true, default: '' },
    termsAndConditions: { type: String, trim: true, default: '' },
    bankDetails: {
      bankName: { type: String, trim: true, default: '' },
      accountName: { type: String, trim: true, default: '' },
      accountNumber: { type: String, trim: true, default: '' },
      iban: { type: String, trim: true, default: '' },
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('BusinessInfo', businessInfoSchema);
