const express = require("express");
const router = express.Router();

const {
  createBrand,
  getBrands,
  getBrand,
  updateBrand,
  deleteBrand,
} = require("../controllers/brandsControllers")

const { authMiddleware } = require("../middlewares/authMiddleware");

router.get("/get-brands", getBrands);
router.get("/get-brand/:id", getBrand);

router.post("/create-brand", authMiddleware, createBrand);
router.put("/update-brand/:id", authMiddleware, updateBrand);
router.delete("/delete-brand/:id", authMiddleware, deleteBrand);

module.exports = router;