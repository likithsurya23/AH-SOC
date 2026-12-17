const express = require("express");
const { protect, requireAdmin } = require("../../middleware/authMiddleware");
const sessionController = require("./session.controller");

const router = express.Router();

router.use(protect);

router.get("/", sessionController.listEvents);
router.get("/:eventId", sessionController.getEventDetails);

module.exports = router;
