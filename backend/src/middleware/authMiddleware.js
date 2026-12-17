const jwt = require("jsonwebtoken");
const env = require("../config/env");
const userRepository = require("../modules/users/user.repository");
const AuthSession = require("../modules/auth/authSession.model");
const { recordAuthAudit } = require("../modules/auth/auth.audit");
const logger = require("../utils/logger");

const extractRequestMeta = (req) => ({
  ip: req.ip || req.socket?.remoteAddress || null,
  userAgent: req.get?.("user-agent") || null,
});

const protect = async (req, res, next) => {
  const meta = extractRequestMeta(req);

  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      await recordAuthAudit({
        event: "UNAUTHORIZED_ACCESS",
        outcome: "failure",
        ip: meta.ip,
        userAgent: meta.userAgent,
        reason: "Missing Bearer token",
      });
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, env.jwtSecret);

    if (decoded.jti) {
      const isRevoked = await AuthSession.exists({
        jti: decoded.jti,
        status: "revoked",
      });
      if (isRevoked) {
        await recordAuthAudit({
          event: "UNAUTHORIZED_ACCESS",
          outcome: "failure",
          userId: decoded.id || null,
          ip: meta.ip,
          userAgent: meta.userAgent,
          reason: "Token revoked",
        });
        return res.status(401).json({
          message: "Session has been revoked",
        });
      }
    }

    const user = await userRepository.findByIdWithoutPassword(decoded.id);
    if (!user) {
      await recordAuthAudit({
        event: "UNAUTHORIZED_ACCESS",
        outcome: "failure",
        ip: meta.ip,
        userAgent: meta.userAgent,
        reason: "User not found for token",
      });
      return res.status(401).json({
        message: "User not found",
      });
    }

    const tokenVersion = decoded.tokenVersion ?? 0;
    const currentVersion = user.tokenVersion ?? 0;
    if (tokenVersion !== currentVersion) {
      await recordAuthAudit({
        event: "UNAUTHORIZED_ACCESS",
        outcome: "failure",
        userId: user._id,
        email: user.email,
        ip: meta.ip,
        userAgent: meta.userAgent,
        reason: "Session invalidated by password change or revocation",
      });
      return res.status(401).json({
        message: "Session has been revoked",
      });
    }

    logger.info("AuthMiddleware", `Authorized user: ${user.email}`);
    req.user = user;
    req.tokenPayload = decoded;
    next();
  } catch (error) {
    const reason =
      error?.name === "TokenExpiredError" ? "Token expired" : "Invalid token";

    await recordAuthAudit({
      event: "UNAUTHORIZED_ACCESS",
      outcome: "failure",
      ip: meta.ip,
      userAgent: meta.userAgent,
      reason,
    });

    return res.status(401).json({
      message: "Invalid or expired token",
    });
  }
};

const requireAdmin = async (req, res, next) => {
  const role = (req.user?.role || "").toLowerCase();
  if (role !== "admin" && role !== "administrator") {
    const meta = extractRequestMeta(req);
    await recordAuthAudit({
      event: "FORBIDDEN_NON_ADMIN",
      outcome: "blocked",
      userId: req.user?._id || null,
      email: req.user?.email || null,
      ip: meta.ip,
      userAgent: meta.userAgent,
      reason: "Administrator role required",
    });
    return res.status(403).json({
      message: "Administrator access required",
    });
  }
  next();
};

module.exports = {
  protect,
  requireAdmin,
};
