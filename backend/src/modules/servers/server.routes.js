const express = require("express");
const { protect } = require("../../middleware/authMiddleware");
const { verifySocServiceAuth } = require("./server.middleware");
const serverController = require("./server.controller");

const router = express.Router();

// Service-to-service endpoints called by AH-Server FastAPI runtime
router.post("/register", verifySocServiceAuth, serverController.registerServer);
router.post("/:serverId/heartbeat", verifySocServiceAuth, serverController.recordHeartbeat);
router.post("/:serverId/sync/batch", verifySocServiceAuth, serverController.processSyncBatch);
router.post(
  "/:serverId/control/:requestId/result",
  verifySocServiceAuth,
  serverController.recordControlResult
);

// Admin/analyst visibility endpoints
router.get("/", protect, serverController.listServers);
router.get("/:serverId", protect, serverController.getServer);

module.exports = router;
