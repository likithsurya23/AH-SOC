const express = require("express");
const { protect, requireAdmin } = require("../../middleware/authMiddleware");
const aiController = require("./ai.controller");

const router = express.Router();

router.use(protect);

router.get("/status", aiController.getStatus);
router.get("/config", aiController.getConfig);
router.put("/config", requireAdmin, aiController.updateConfig);
router.get("/performance", aiController.getPerformance);
router.get("/responses", aiController.getResponses);

module.exports = router;
