const express = require("express");
const { protect, requireAdmin } = require("../../middleware/authMiddleware");
const evaluationController = require("./evaluation.controller");

const router = express.Router();

router.use(protect);

router.get("/", evaluationController.listRuns);
router.get("/:runId", evaluationController.getRun);
router.get("/:runId/export", evaluationController.exportRun);

router.post("/", requireAdmin, evaluationController.createRun);
router.patch("/:runId", requireAdmin, evaluationController.updateRun);
router.patch("/:runId/realism", requireAdmin, evaluationController.submitRealism);

module.exports = router;
