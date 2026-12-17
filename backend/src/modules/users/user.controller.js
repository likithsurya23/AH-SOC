const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const logger = require("../../utils/logger");
const AppError = require("../../utils/appError");
const AuditLog = require("../audit-logs/auditLog.model");
const userRepository = require("./user.repository");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_REFRESH_INTERVALS = [15, 30, 60];
const VALID_TIME_FORMATS = ["12h", "24h"];

const getProfile = (req, res) => {
  logger.info("Users", `Profile requested for: ${req.user.email}`);
  res.json({
    message: "Authenticated successfully",
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      preferences: req.user.preferences || {
        notifications: {
          threatIntelligence: true,
          decoyOutages: true,
          aiResponderAlerts: true,
        },
        refreshIntervalSeconds: 30,
        timeFormat: "24h",
      },
    },
  });
};

const getPreferences = (req, res) => {
  res.json({
    message: "Preferences retrieved successfully",
    preferences: req.user.preferences || {
      notifications: {
        threatIntelligence: true,
        decoyOutages: true,
        aiResponderAlerts: true,
      },
      refreshIntervalSeconds: 30,
      timeFormat: "24h",
    },
  });
};

const updatePreferences = async (req, res, next) => {
  try {
    const body = req.body || {};
    const current = req.user.preferences || {
      notifications: {
        threatIntelligence: true,
        decoyOutages: true,
        aiResponderAlerts: true,
      },
      refreshIntervalSeconds: 30,
      timeFormat: "24h",
    };

    const nextPrefs = {
      notifications: {
        threatIntelligence:
          typeof body.notifications?.threatIntelligence === "boolean"
            ? body.notifications.threatIntelligence
            : current.notifications?.threatIntelligence ?? true,
        decoyOutages:
          typeof body.notifications?.decoyOutages === "boolean"
            ? body.notifications.decoyOutages
            : current.notifications?.decoyOutages ?? true,
        aiResponderAlerts:
          typeof body.notifications?.aiResponderAlerts === "boolean"
            ? body.notifications.aiResponderAlerts
            : current.notifications?.aiResponderAlerts ?? true,
      },
      refreshIntervalSeconds:
        body.refreshIntervalSeconds !== undefined
          ? body.refreshIntervalSeconds
          : current.refreshIntervalSeconds ?? 30,
      timeFormat:
        body.timeFormat !== undefined
          ? body.timeFormat
          : current.timeFormat ?? "24h",
    };

    if (!VALID_REFRESH_INTERVALS.includes(nextPrefs.refreshIntervalSeconds)) {
      throw new AppError("refreshIntervalSeconds must be 15, 30, or 60", 400);
    }
    if (!VALID_TIME_FORMATS.includes(nextPrefs.timeFormat)) {
      throw new AppError('timeFormat must be "12h" or "24h"', 400);
    }

    const updated = await userRepository.updatePreferences(req.user._id, nextPrefs);

    await AuditLog.create({
      auditId: `aud-pref-${crypto.randomUUID()}`,
      category: "configuration",
      action: "PREFERENCES_UPDATED",
      description: `Updated application and notification preferences for ${req.user.email}`,
      outcome: "success",
      actorId: req.user._id,
      actorEmail: req.user.email,
      targetType: "user",
      targetId: String(req.user._id),
      changes: nextPrefs,
      ip: req.ip || req.socket?.remoteAddress || null,
      userAgent: req.get?.("user-agent") || null,
    }).catch(() => {});

    res.json({
      message: "Preferences updated successfully",
      preferences: updated.preferences,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Users", "Update preferences failed", { error: error.message });
      return res.status(500).json({ message: "Failed to update preferences" });
    }
    next(error);
  }
};

const listUsers = async (_req, res, next) => {
  try {
    const users = await userRepository.findAllWithoutPassword();
    res.json({
      message: "Users retrieved successfully",
      users,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Users", "List users failed", { error: error.message });
      return res.status(500).json({ message: "Failed to list users" });
    }
    next(error);
  }
};

const createAnalyst = async (req, res, next) => {
  try {
    const { name, email, password } = req.body || {};

    if (typeof name !== "string" || !name.trim()) {
      throw new AppError("Analyst name is required", 400);
    }
    if (typeof email !== "string" || !EMAIL_REGEX.test(email.toLowerCase().trim())) {
      throw new AppError("A valid email address is required", 400);
    }
    if (typeof password !== "string" || password.length < 8) {
      throw new AppError("Password must be at least 8 characters long", 400);
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existing = await userRepository.findByEmail(normalizedEmail);
    if (existing) {
      throw new AppError("Email is already registered", 409);
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const analyst = await userRepository.createUser({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: "analyst",
    });

    await AuditLog.create({
      auditId: `aud-user-${crypto.randomUUID()}`,
      category: "authentication",
      action: "ANALYST_CREATED",
      description: `Administrator provisioned security analyst account (${analyst.email})`,
      outcome: "success",
      actorId: req.user._id,
      actorEmail: req.user.email,
      targetType: "user",
      targetId: String(analyst._id),
      changes: { email: analyst.email, role: "analyst" },
      ip: req.ip || req.socket?.remoteAddress || null,
      userAgent: req.get?.("user-agent") || null,
    });

    res.status(201).json({
      message: "Security analyst user created successfully",
      user: {
        id: analyst._id,
        name: analyst.name,
        email: analyst.email,
        role: analyst.role,
      },
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Users", "Create analyst failed", { error: error.message });
      return res.status(500).json({ message: "Failed to create security analyst user" });
    }
    next(error);
  }
};

module.exports = {
  getProfile,
  getPreferences,
  updatePreferences,
  listUsers,
  createAnalyst,
};
