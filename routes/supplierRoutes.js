const express = require("express");
const router = express.Router();

const {
  createSupplier,
  getSuppliers,
  getSupplier,
  updateSupplier,
  deleteSupplier,
  deactivateSupplier,
  searchSuppliers,
  getPurchaseHistory,
  getPayments,
  getReturns,
  getOutstandingBalance,
  getStatement,
  getLedger,
} = require("../controllers/supplierController");

const { authMiddleware } = require("../middlewares/authMiddleware");

// List + search (must come before /:id)
router.get("/", getSuppliers);
router.get("/search", searchSuppliers);

// Account reports (specific routes before /:id)
router.get("/:supplierId/purchases", getPurchaseHistory);
router.get("/:supplierId/payments", getPayments);
router.get("/:supplierId/returns", getReturns);
router.get("/:supplierId/balance", getOutstandingBalance);
router.get("/:supplierId/statement", getStatement);
router.get("/:supplierId/ledger", getLedger);

// Single supplier (last so it doesn't shadow above)
router.get("/:id", getSupplier);

// Mutations
router.post("/", authMiddleware, createSupplier);
router.put("/:id", authMiddleware, updateSupplier);
router.patch("/:id/deactivate", authMiddleware, deactivateSupplier);
router.delete("/:id", authMiddleware, deleteSupplier);

module.exports = router;