const AppError = require("../utils/appError");
const logger = require("../utils/logger");

const notFoundHandler = (req, _res, next) => {
  next(new AppError(`Route not found: ${req.originalUrl}`, 404));
};

const errorHandler = (err, _req, res, _next) => {
  const statusCode = err.statusCode || 500;
  const message = err.isOperational ? err.message : "Internal server error";

  if (statusCode >= 500) {
    logger.error("ErrorHandler", err.message);
  }

  res.status(statusCode).json({ message });
};

module.exports = {
  notFoundHandler,
  errorHandler,
};
