const logger = require("../../utils/logger");
const authService = require("./auth.service");
const { recordAuthAudit } = require("./auth.audit");
const {
  validateLoginInput,
  validateChangePasswordInput,
} = require("./auth.validation");

const extractRequestMeta = (req) => ({
  ip: req.ip || req.socket?.remoteAddress || null,
  userAgent: req.get?.("user-agent") || null,
});

const registerDisabled = async (req, res) => {
  const meta = extractRequestMeta(req);
  await recordAuthAudit({
    event: "REGISTER_BLOCKED",
    outcome: "blocked",
    email: typeof req.body?.email === "string" ? req.body.email.toLowerCase().trim() : null,
    ip: meta.ip,
    userAgent: meta.userAgent,
    reason: "Public registration is disabled",
  });

  return res.status(403).json({
    message: "Public registration is disabled. Contact a system administrator.",
  });
};

const login = async (req, res, next) => {
  try {
    const input = validateLoginInput(req.body || {});
    const result = await authService.login({
      ...input,
      meta: extractRequestMeta(req),
    });
    res.json(result);
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Auth", "Login error:", error.message);
      return res.status(500).json({ message: "Login failed" });
    }
    next(error);
  }
};

const logout = async (req, res, next) => {
  try {
    const result = await authService.logout({
      user: req.user,
      tokenPayload: req.tokenPayload,
      meta: extractRequestMeta(req),
    });
    res.json(result);
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Auth", "Logout error:", error.message);
      return res.status(500).json({ message: "Logout failed" });
    }
    next(error);
  }
};

const changePassword = async (req, res, next) => {
  try {
    const input = validateChangePasswordInput(req.body || {});
    const result = await authService.changePassword({
      userId: req.user._id,
      ...input,
      meta: extractRequestMeta(req),
    });
    res.json(result);
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Auth", "Change password error:", error.message);
      return res.status(500).json({ message: "Password update failed" });
    }
    next(error);
  }
};

module.exports = {
  registerDisabled,
  login,
  logout,
  changePassword,
};
