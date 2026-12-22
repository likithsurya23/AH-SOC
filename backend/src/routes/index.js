const express = require("express");
const { authLimiter } = require("../middleware/rateLimiter");
const aiRoutes = require("../modules/ai/ai.routes");
const auditLogRoutes = require("../modules/audit-logs/auditLog.routes");
const authRoutes = require("../modules/auth/auth.routes");
const dashboardRoutes = require("../modules/dashboard/dashboard.routes");
const decoyRoutes = require("../modules/decoys/decoy.routes");
const evaluationRoutes = require("../modules/evaluations/evaluation.routes");
const eventRoutes = require("../modules/sessions/event.routes");
const healthRoutes = require("../modules/health/health.routes");
const notificationRoutes = require("../modules/notifications/notification.routes");
const serverRoutes = require("../modules/servers/server.routes");
const sessionInternalRoutes = require("../modules/sessions/session.internal.routes");
const sessionRoutes = require("../modules/sessions/session.routes");
const threatRoutes = require("../modules/threats/threat.routes");
const userRoutes = require("../modules/users/user.routes");

const router = express.Router();

router.use("/health", healthRoutes);
router.use("/auth", authLimiter, authRoutes);
router.use("/users", userRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/decoys", decoyRoutes);
router.use("/internal/sessions", sessionInternalRoutes);
router.use("/sessions", sessionRoutes);
router.use("/events", eventRoutes);
router.use("/ai", aiRoutes);
router.use("/evaluations", evaluationRoutes);
router.use("/threats", threatRoutes);
router.use("/notifications", notificationRoutes);
router.use("/servers", serverRoutes);
router.use("/audit-logs", auditLogRoutes);

module.exports = router;
