const express = require("express");
const { protect, requireAdmin } = require("../../middleware/authMiddleware");
const userController = require("./user.controller");

const router = express.Router();

router.use(protect);

// Authenticated user endpoints (admin + security analyst)
router.get("/profile", userController.getProfile);
router.get("/preferences", userController.getPreferences);
router.patch("/preferences", userController.updatePreferences);

// Administrator-only user provisioning
router.get("/", requireAdmin, userController.listUsers);
router.post("/", requireAdmin, userController.createAnalyst);

module.exports = router;
