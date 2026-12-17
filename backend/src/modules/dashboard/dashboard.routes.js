const express = require("express");
const { protect, requireAdmin } = require("../../middleware/authMiddleware");
const dashboardController = require("./dashboard.controller");

const router = express.Router();

router.use(protect);

router.get("/overview", dashboardController.getOverview);
router.get("/activity", dashboardController.getActivity);

module.exports = router;
