const express = require("express");
const { protect, requireAdmin } = require("../../middleware/authMiddleware");
const AuditLog = require("./auditLog.model");
const logger = require("../../utils/logger");

const router = express.Router();

router.use(protect, requireAdmin);

router.get("/", async (req, res) => {
  try {
    const query = req.query || {};
    const page = query.page === undefined ? 1 : Number(query.page);
    const limit = query.limit === undefined ? 25 : Number(query.limit);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
      return res.status(400).json({ message: "Invalid pagination parameters" });
    }

    const filter = {};
    if (query.category && query.category !== "all") {
      filter.category = query.category;
    }
    if (query.outcome && query.outcome !== "all") {
      filter.outcome = query.outcome;
    }
    if (query.q && typeof query.q === "string" && query.q.trim()) {
      const escaped = query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(escaped, "i");
      filter.$or = [{ auditId: regex }, { action: regex }, { targetId: regex }, { description: regex }];
    }
    if (query.from || query.to) {
      filter.createdAt = {};
      if (query.from) filter.createdAt.$gte = new Date(query.from);
      if (query.to) filter.createdAt.$lte = new Date(query.to);
    }

    const [logs, total] = await Promise.all([
      AuditLog.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      AuditLog.countDocuments(filter),
    ]);

    res.json({
      message: "Audit logs retrieved successfully",
      logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (error) {
    logger.error("AuditLogs", "List audit logs failed", { error: error.message });
    res.status(500).json({ message: "Failed to load audit logs" });
  }
});

router.get("/:auditId", async (req, res) => {
  try {
    const log = await AuditLog.findOne({ auditId: req.params.auditId }).lean();
    if (!log) {
      return res.status(404).json({ message: "Audit log record not found" });
    }
    res.json({
      message: "Audit log retrieved successfully",
      log,
    });
  } catch (error) {
    logger.error("AuditLogs", "Get audit log failed", { error: error.message });
    res.status(500).json({ message: "Failed to load audit log record" });
  }
});

module.exports = router;
