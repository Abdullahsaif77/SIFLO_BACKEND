const CashSession = require('../models/CashSession');

async function generateSessionNumber() {
  const year = new Date().getFullYear();
  const prefix = `CS-${year}-`;

  const last = await CashSession.findOne({
    sessionNumber: { $regex: `^${prefix}` },
  }).sort({ sessionNumber: -1 });

  let next = 1;
  if (last) {
    const lastSeq = parseInt(last.sessionNumber.split('-')[2], 10);
    if (!Number.isNaN(lastSeq)) next = lastSeq + 1;
  }

  return `${prefix}${String(next).padStart(5, '0')}`;
}

module.exports = generateSessionNumber;
