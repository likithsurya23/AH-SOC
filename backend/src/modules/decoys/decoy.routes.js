const express = require("express");
const { protect, requireAdmin } = require("../../middleware/authMiddleware");
const { verifyDecoyHeartbeat } = require("./decoy.middleware");
const decoyController = require("./decoy.controller");

const router = express.Router();

// Internal decoy runtime heartbeat (uses dedicated internal secret, not admin JWT)
router.post("/:decoyId/heartbeat", verifyDecoyHeartbeat, decoyController.recordHeartbeat);

// Authenticated decoy read/health endpoints + admin-only mutation/control
router.use(protect);

router.get("/", decoyController.listDecoys);
router.post("/", requireAdmin, decoyController.registerDecoy);
router.get("/:decoyId", decoyController.getDecoy);
router.patch("/:decoyId/config", requireAdmin, decoyController.updateDecoyConfig);
router.get("/:decoyId/health", decoyController.checkDecoyHealth);
router.post("/:decoyId/start", requireAdmin, decoyController.startDecoy);
router.post("/:decoyId/stop", requireAdmin, decoyController.stopDecoy);
router.post("/:decoyId/restart", requireAdmin, decoyController.restartDecoy);
router.delete("/:decoyId", requireAdmin, decoyController.deleteDecoy);

module.exports = router;
