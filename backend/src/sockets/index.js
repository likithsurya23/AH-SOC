const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const env = require("../config/env");
const logger = require("../utils/logger");
const userRepository = require("../modules/users/user.repository");
const AuthSession = require("../modules/auth/authSession.model");
const sessionPublisher = require("../modules/sessions/session.publisher");

const initSocketServer = (httpServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: env.corsOrigins,
      methods: ["GET", "POST"],
    },
  });

  io.use(async (socket, next) => {
    try {
      const authHeader = socket.handshake.headers?.authorization;
      const bearerToken =
        authHeader && authHeader.startsWith("Bearer ")
          ? authHeader.slice(7).trim()
          : null;
      const token = (socket.handshake.auth?.token || bearerToken || "").trim();

      if (!token) {
        return next(new Error("Authentication required"));
      }

      const decoded = jwt.verify(token, env.jwtSecret);
      if (decoded.jti) {
        const isRevoked = await AuthSession.exists({
          jti: decoded.jti,
          status: "revoked",
        });
        if (isRevoked) {
          return next(new Error("Session has been revoked"));
        }
      }

      const user = await userRepository.findByIdWithoutPassword(decoded.id);
      if (!user) {
        return next(new Error("User not found"));
      }

      if ((decoded.tokenVersion ?? 0) !== (user.tokenVersion ?? 0)) {
        return next(new Error("Session has been revoked"));
      }

      const role = (user.role || "").toLowerCase();
      if (role !== "admin" && role !== "administrator" && role !== "analyst") {
        return next(new Error("Authorized role required"));
      }

      socket.user = {
        id: String(user._id),
        email: user.email,
        role: user.role,
      };
      next();
    } catch (_error) {
      next(new Error("Invalid or expired token"));
    }
  });

  io.on("connection", (socket) => {
    socket.join(`user:${socket.user.id}`);
    logger.info("Socket", `Authenticated admin connected: ${socket.user.email}`, {
      socketId: socket.id,
    });

    socket.on("disconnect", (reason) => {
      logger.info("Socket", `Admin disconnected: ${socket.user.email}`, {
        socketId: socket.id,
        reason,
      });
    });
  });

  sessionPublisher.setSocketServer(io);
  return io;
};

module.exports = {
  initSocketServer,
};
