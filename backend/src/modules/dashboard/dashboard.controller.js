const logger = require("../../utils/logger");
const dashboardService = require("./dashboard.service");

const getOverview = async (req, res, next) => {
  try {
    const data = await dashboardService.getOverview(req.user._id);
    res.json({
      message: "Dashboard overview retrieved successfully",
      ...data,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Dashboard", "Overview failed", { error: error.message });
      return res.status(500).json({ message: "Failed to load dashboard overview" });
    }
    next(error);
  }
};

const getActivity = async (req, res, next) => {
  try {
    const range = (req.query?.range || "24H").toUpperCase();
    const service = (req.query?.service || "all").toLowerCase();
    const data = await dashboardService.getActivityChart({ range, service });
    res.json({
      message: "Dashboard activity retrieved successfully",
      ...data,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Dashboard", "Activity query failed", { error: error.message });
      return res.status(500).json({ message: "Failed to load activity analytics" });
    }
    next(error);
  }
};

module.exports = {
  getOverview,
  getActivity,
};
