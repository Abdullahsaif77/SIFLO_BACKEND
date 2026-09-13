const jwt = require("jsonwebtoken");
const User = require("../models/users");

function authMiddleware(req, res, next) {
  let token; 
  let decoded

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer")
  ) {
    token = req.headers.authorization.split(" ")[1];
  }

  if (!token) {
    return res.status(401).json({ message: "Not authorized, no token" });
  }

  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    return res.status(401).json({ message: "Invalid or expired token" });
  }

  User.findById(decoded.id)
    .then(function (user) {
      if (!user) {
        return res.status(401).json({ message: "User no longer exists" });
      }
      req.user = user;
      next();
    })
    .catch(function (error) {
      return res.status(500).json({ message: error.message });
    });
}

module.exports = { authMiddleware };