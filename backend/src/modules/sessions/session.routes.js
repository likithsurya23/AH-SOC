const express = require("express");
const { protect, requireAdmin } = require("../../middleware/authMiddleware");
const sessionController = require("./session.controller");

const router = express.Router();

router.use(protect);

router.get("/", sessionController.listSessions);
router.get("/:sessionId", sessionController.getSessionDetails);
router.get("/:sessionId/events", sessionController.getSessionEvents);

module.exports = router;
