const express = require("express");
const router = express.Router();

const {
  createCustomer,
  getCustomers,
  getCustomer,
  updateCustomer,
  deleteCustomer,
  deactivateCustomer,
  searchCustomers,
} = require("../controllers/customerController");

const { authMiddleware } = require("../middlewares/authMiddleware");

router.get("/get-customers", getCustomers);
router.get("/search", searchCustomers);
router.get("/get-customer/:id", getCustomer);

router.post("/create-customer/", authMiddleware, createCustomer);
router.put("/update-customer/:id", authMiddleware, updateCustomer);
router.patch("/:id/deactivate", authMiddleware, deactivateCustomer);
router.delete("/:id", authMiddleware, deleteCustomer);

module.exports = router;