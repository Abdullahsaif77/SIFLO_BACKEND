const express = require("express")
const router = express.Router()

const {
  register,
  login,
  forgotPassword,
  verifyOtp,
  resetPassword,
} = require("../controllers/authControllers");

// Auth
router.post("/register", register);
router.post("/login", login);

// Forgot password 
router.post("/forgot-password", forgotPassword); 
router.post("/verify-otp", verifyOtp);           
router.put("/reset-password", resetPassword); 

module.exports = router