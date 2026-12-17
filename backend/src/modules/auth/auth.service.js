const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const env = require("../../config/env");
const AppError = require("../../utils/appError");
const userRepository = require("../users/user.repository");
const AuthSession = require("./authSession.model");
const { recordAuthAudit } = require("./auth.audit");

const isAuthorizedRole = (role) => {
  const normalized = (role || "").toLowerCase();
  return (
    normalized === "admin" ||
    normalized === "administrator" ||
    normalized === "analyst"
  );
};

const generateToken = (user, jti = crypto.randomUUID()) => {
  return jwt.sign(
    {
      id: user._id,
      role: user.role,
      tokenVersion: user.tokenVersion ?? 0,
      jti,
    },
    env.jwtSecret,
    {
      expiresIn: env.jwtExpiresIn,
    }
  );
};

const formatUserResponse = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
});

const login = async ({ email, password, meta = {} }) => {
  const user = await userRepository.findByEmail(email);

  if (!user || !(await bcrypt.compare(password, user.password))) {
    await recordAuthAudit({
      event: "LOGIN_FAILED",
      outcome: "failure",
      email,
      ip: meta.ip,
      userAgent: meta.userAgent,
      reason: "Invalid credentials",
    });
    throw new AppError("Invalid email or password", 401);
  }

  if (!isAuthorizedRole(user.role)) {
    await recordAuthAudit({
      event: "LOGIN_FAILED",
      outcome: "blocked",
      userId: user._id,
      email: user.email,
      ip: meta.ip,
      userAgent: meta.userAgent,
      reason: "Unauthorized role login rejected",
    });
    throw new AppError("Invalid email or password", 401);
  }

  const jti = crypto.randomUUID();
  const token = generateToken(user, jti);
  const decoded = jwt.decode(token);

  await AuthSession.create({
    jti,
    userId: user._id,
    tokenVersion: user.tokenVersion ?? 0,
    status: "active",
    ip: meta.ip || null,
    userAgent: meta.userAgent || null,
    issuedAt: new Date(),
    expiresAt: decoded?.exp
      ? new Date(decoded.exp * 1000)
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });

  await recordAuthAudit({
    event: "LOGIN_SUCCESS",
    outcome: "success",
    userId: user._id,
    email: user.email,
    ip: meta.ip,
    userAgent: meta.userAgent,
  });

  return {
    message: "Login successful",
    token,
    user: formatUserResponse(user),
  };
};

const logout = async ({ user, tokenPayload, meta = {} }) => {
  if (tokenPayload?.jti) {
    const expiresAt = tokenPayload.exp
      ? new Date(tokenPayload.exp * 1000)
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await AuthSession.updateOne(
      { jti: tokenPayload.jti },
      {
        $set: {
          status: "revoked",
          revokedAt: new Date(),
          revokedReason: "logout",
        },
        $setOnInsert: {
          jti: tokenPayload.jti,
          userId: user._id,
          tokenVersion: tokenPayload.tokenVersion ?? (user.tokenVersion ?? 0),
          issuedAt: new Date(),
          expiresAt,
        },
      },
      { upsert: true }
    );
  }

  await recordAuthAudit({
    event: "LOGOUT",
    outcome: "success",
    userId: user._id,
    email: user.email,
    ip: meta.ip,
    userAgent: meta.userAgent,
  });

  return {
    message: "Logged out successfully",
  };
};

const changePassword = async ({ userId, currentPassword, newPassword, meta = {} }) => {
  const user = await userRepository.findByIdWithPassword(userId);
  if (!user) {
    throw new AppError("User not found", 404);
  }

  const isCurrentValid = await bcrypt.compare(currentPassword, user.password);
  if (!isCurrentValid) {
    await recordAuthAudit({
      event: "PASSWORD_CHANGE_FAILED",
      outcome: "failure",
      userId: user._id,
      email: user.email,
      ip: meta.ip,
      userAgent: meta.userAgent,
      reason: "Incorrect current password",
    });
    throw new AppError("Current password is incorrect", 401);
  }

  const hashedPassword = await bcrypt.hash(newPassword, 12);
  await userRepository.updatePasswordAndRevokeSessions(userId, hashedPassword);

  await AuthSession.updateMany(
    { userId: user._id, status: "active" },
    {
      $set: {
        status: "revoked",
        revokedAt: new Date(),
        revokedReason: "password_change",
      },
    }
  );

  await recordAuthAudit({
    event: "PASSWORD_CHANGED",
    outcome: "success",
    userId: user._id,
    email: user.email,
    ip: meta.ip,
    userAgent: meta.userAgent,
    reason: "All active sessions revoked",
  });

  return {
    message: "Password updated successfully. Please sign in again.",
  };
};

module.exports = {
  isAuthorizedRole,
  generateToken,
  formatUserResponse,
  login,
  logout,
  changePassword,
};
