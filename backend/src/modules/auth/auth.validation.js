const AppError = require("../../utils/appError");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validateLoginInput = ({ email, password } = {}) => {
  if (typeof email !== "string" || typeof password !== "string") {
    throw new AppError("Email and password are required", 400);
  }

  const normalizedEmail = email.toLowerCase().trim();
  if (!normalizedEmail || !password) {
    throw new AppError("Email and password are required", 400);
  }

  if (!EMAIL_REGEX.test(normalizedEmail)) {
    throw new AppError("Please provide a valid email address", 400);
  }

  return {
    email: normalizedEmail,
    password,
  };
};

const validateChangePasswordInput = ({ currentPassword, newPassword, confirmPassword } = {}) => {
  if (typeof currentPassword !== "string" || typeof newPassword !== "string") {
    throw new AppError("Current password and new password are required", 400);
  }

  if (!currentPassword || !newPassword) {
    throw new AppError("Current password and new password are required", 400);
  }

  if (newPassword.length < 8) {
    throw new AppError("New password must be at least 8 characters long", 400);
  }

  if (newPassword === currentPassword) {
    throw new AppError("New password must be different from current password", 400);
  }

  if (confirmPassword !== undefined && newPassword !== confirmPassword) {
    throw new AppError("New password and confirmation do not match", 400);
  }

  return {
    currentPassword,
    newPassword,
  };
};

module.exports = {
  validateLoginInput,
  validateChangePasswordInput,
};
