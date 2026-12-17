const express = require("express");
const { protect, requireAdmin } = require("../../middleware/authMiddleware");
const authController = require("./auth.controller");

const router = express.Router();

router.post("/register", authController.registerDisabled);
router.post("/login", authController.login);
router.post("/logout", protect, authController.logout);
router.post("/change-password", protect, authController.changePassword);

module.exports = router;
