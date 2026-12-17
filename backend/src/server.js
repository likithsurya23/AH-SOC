const env = require("./config/env");
const { connectDB, disconnectDB } = require("./config/db");
const { connectRedis, disconnectRedis } = require("./config/redis");
const app = require("./app");
const { initSocketServer } = require("./sockets");
const logger = require("./utils/logger");

let server = null;
let shuttingDown = false;

const shutdown = async (signal, exitCode = 0) => {
  if (shuttingDown) return;
  shuttingDown = true;

  logger.info("Server", `Shutdown initiated (${signal})`);

  const forceTimer = setTimeout(() => {
    logger.error("Server", "Forced shutdown after timeout");
    process.exit(1);
  }, 10000);
  forceTimer.unref();

  try {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
      logger.info("Server", "HTTP server closed");
    }
    await Promise.allSettled([disconnectDB(), disconnectRedis()]);
    clearTimeout(forceTimer);
    logger.info("Server", "Graceful shutdown complete");
    process.exit(exitCode);
  } catch (error) {
    logger.error("Server", "Error during shutdown", { error: error.message });
    process.exit(1);
  }
};

process.on("SIGINT", () => void shutdown("SIGINT", 0));
process.on("SIGTERM", () => void shutdown("SIGTERM", 0));
process.on("unhandledRejection", (reason) => {
  const message = reason instanceof Error ? reason.message : String(reason);
  logger.error("Process", "Unhandled promise rejection", { error: message });
});
process.on("uncaughtException", (error) => {
  logger.error("Process", "Uncaught exception", { error: error.message });
  void shutdown("uncaughtException", 1);
});

const startServer = async () => {
  logger.info("Server", "Initializing Adaptive AI Honeypot backend...");
  await connectDB();
  await connectRedis();

  server = app.listen(env.port, "0.0.0.0", () => {
    logger.info("Server", `Running on http://0.0.0.0:${env.port}`, {
      env: env.nodeEnv,
    });
  });
  initSocketServer(server);
};

startServer();
