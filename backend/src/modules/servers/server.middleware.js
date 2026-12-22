const crypto = require("crypto");
const env = require("../../config/env");
const AppError = require("../../utils/appError");
const logger = require("../../utils/logger");

const safeCompare = (a, b) => {
  if (!a || !b || typeof a !== "string" || typeof b !== "string") {
    return false;
  }
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
};

const computeHmacSignature = (secret, timestamp, method, path, rawBodyBuffer) => {
  const prefix = Buffer.from(`${timestamp}.${method.toUpperCase()}.${path}.`, "utf8");
  const bodyBuf = Buffer.isBuffer(rawBodyBuffer)
    ? rawBodyBuffer
    : Buffer.from(rawBodyBuffer || "", "utf8");
  return crypto
    .createHmac("sha256", secret)
    .update(Buffer.concat([prefix, bodyBuf]))
    .digest("hex");
};

const verifySocServiceAuth = (req, _res, next) => {
  if (!env.socApiKey) {
    return next(new AppError("SOC service authentication is not configured", 503));
  }

  const providedKey = req.get("x-soc-api-key") || "";
  if (!safeCompare(providedKey, env.socApiKey)) {
    logger.warn("SocAuth", "Invalid or missing x-soc-api-key", {
      path: req.originalUrl,
    });
    return next(new AppError("Unauthorized SOC service request", 401));
  }

  if (env.socSharedSecret) {
    const timestamp = req.get("x-soc-timestamp") || "";
    const signature = req.get("x-soc-signature") || "";

    if (!timestamp || !signature) {
      logger.warn("SocAuth", "Missing HMAC signature headers", {
        path: req.originalUrl,
      });
      return next(new AppError("Signed SOC requests require x-soc-timestamp and x-soc-signature", 401));
    }

    const tsInt = Number(timestamp);
    if (!Number.isInteger(tsInt)) {
      return next(new AppError("x-soc-timestamp must be a Unix epoch integer", 401));
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - tsInt) > env.socSignatureTtlSeconds) {
      return next(new AppError("SOC request signature timestamp has expired", 401));
    }

    const requestPath = req.originalUrl.split("?")[0];
    const expectedSig = computeHmacSignature(
      env.socSharedSecret,
      timestamp,
      req.method,
      requestPath,
      req.rawBody || Buffer.alloc(0)
    );

    if (!safeCompare(signature, expectedSig)) {
      logger.warn("SocAuth", "Invalid HMAC signature", {
        path: requestPath,
      });
      return next(new AppError("SOC request HMAC signature verification failed", 401));
    }
  }

  return next();
};

module.exports = {
  verifySocServiceAuth,
  computeHmacSignature,
};
