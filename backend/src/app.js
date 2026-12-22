const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const env = require("./config/env");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");
const { apiLimiter } = require("./middleware/rateLimiter");
const requestLogger = require("./middleware/requestLogger");
const healthController = require("./modules/health/health.controller");
const apiRoutes = require("./routes");
const logger = require("./utils/logger");

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: env.corsOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);
app.use(
  express.json({
    limit: env.bodyLimit,
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: false, limit: env.bodyLimit }));
app.use(requestLogger);
app.use("/api", apiLimiter);

app.get("/", (_req, res) => {
  logger.info("Server", "Health check endpoint hit");
  res.json({
    message: "Adaptive AI Honeypot API is running",
    status: "success",
  });
});

app.get("/health", healthController.getLiveness);
app.use("/api", apiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
