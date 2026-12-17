const express = require("express");
const { protect, requireAdmin } = require("../../middleware/authMiddleware");
const healthController = require("./health.controller");

const router = express.Router();

router.get("/live", healthController.getLiveness);
router.get("/ready", healthController.getReadiness);
router.get("/details", protect, requireAdmin, healthController.getDetailedHealth);

module.exports = router;
