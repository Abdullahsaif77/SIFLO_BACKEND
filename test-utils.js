require('dotenv').config();
const mongoose = require('mongoose');

const connectDb = require('./config/db');
const getNextInvoiceNumber = require('./utils/getNextInvoiceNumber');

(async () => {
  await connectDb();

  const fakeUserA = new mongoose.Types.ObjectId();
  const fakeUserB = new mongoose.Types.ObjectId();

  // User A: 3 invoices
  console.log('User A:', await getNextInvoiceNumber(fakeUserA)); // INV-2026-00001
  console.log('User A:', await getNextInvoiceNumber(fakeUserA)); // INV-2026-00002
  console.log('User A:', await getNextInvoiceNumber(fakeUserA)); // INV-2026-00003

  // User B: independent counter
  console.log('User B:', await getNextInvoiceNumber(fakeUserB)); // INV-2026-00001 ✅
  console.log('User B:', await getNextInvoiceNumber(fakeUserB)); // INV-2026-00002 ✅

  // User A continues
  console.log('User A:', await getNextInvoiceNumber(fakeUserA)); // INV-2026-00004

  await mongoose.disconnect();
})();
