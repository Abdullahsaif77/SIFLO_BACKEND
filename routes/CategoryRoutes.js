const express = require("express");
const router = express.Router();

const {
  createCategory,
  getCategories,
  getCategory,
  updateCategory,
  deleteCategory,
  searchCategories,
} = require("../controllers/CategoryController");

const { authMiddleware } = require("../middlewares/authMiddleware");

router.get("/", getCategories);
router.get("/search", searchCategories);
router.get("/:id", getCategory);

router.post("/", authMiddleware, createCategory);
router.put("/:id", authMiddleware, updateCategory);
router.delete("/:id", authMiddleware, deleteCategory);

module.exports = router;