const express = require("express");
const { protect, requireAdmin } = require("../../middleware/authMiddleware");
const threatController = require("./threat.controller");

const router = express.Router();

router.use(protect);

router.get("/summary", threatController.getSummary);
router.get("/indicators", threatController.listIndicators);
router.get("/indicators/:indicatorId", threatController.getIndicatorDetails);
router.get("/indicators/:indicatorId/evidence", threatController.getIndicatorEvidence);
router.patch("/indicators/:indicatorId/review", threatController.reviewIndicator);
router.get("/indicators/:indicatorId/rules", threatController.getRuleDraft);

module.exports = router;
