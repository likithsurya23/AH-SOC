const crypto = require("crypto");
const axios = require("axios");
const env = require("../../config/env");
const AppError = require("../../utils/appError");
const { computeHmacSignature } = require("../servers/server.middleware");

const ALLOWED_LIFECYCLE_ACTIONS = new Set(["create", "start", "stop", "restart", "delete"]);
const TRANSIENT_NETWORK_CODES = new Set(["ECONNRESET", "ECONNABORTED", "ETIMEDOUT"]);

const buildSignedHeaders = (method, path, bodyString = "") => {
  const headers = {
    "Content-Type": "application/json",
  };
  if (env.socApiKey) {
    headers["x-soc-api-key"] = env.socApiKey;
  }
  if (env.socSharedSecret) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    headers["x-soc-timestamp"] = timestamp;
    headers["x-soc-signature"] = computeHmacSignature(
      env.socSharedSecret,
      timestamp,
      method,
      path,
      Buffer.from(bodyString, "utf8")
    );
  }
  return headers;
};

const postSignedWithRetry = async (path, payload, attempts = 2) => {
  const bodyString = JSON.stringify(payload);
  let lastErr = null;
  for (let i = 0; i < attempts; i += 1) {
    try {
      const headers = buildSignedHeaders("POST", path, bodyString);
      return await axios.post(`${env.honeypotRuntimeUrl}${path}`, bodyString, {
        headers,
        timeout: env.honeypotRuntimeTimeoutMs,
      });
    } catch (err) {
      lastErr = err;
      if (!TRANSIENT_NETWORK_CODES.has(err.code) || i === attempts - 1) {
        throw err;
      }
    }
  }
  throw lastErr;
};

const getRuntimeStatus = async () => {
  if (!env.honeypotRuntimeUrl) {
    return {
      available: false,
      driver: "fastapi",
      reason: "HONEYPOT_RUNTIME_URL is not configured",
    };
  }

  const path = "/api/runtime/status";
  try {
    const headers = buildSignedHeaders("GET", path, "");
    const response = await axios.get(`${env.honeypotRuntimeUrl}${path}`, {
      headers,
      timeout: env.honeypotRuntimeTimeoutMs,
    });
    const data = response.data?.data || response.data || {};
    return {
      available: true,
      driver: "fastapi",
      runtimeUrl: env.honeypotRuntimeUrl,
      dockerAvailable: Boolean(data.docker_available),
      serverId: data.server_id || null,
    };
  } catch (err) {
    return {
      available: false,
      driver: "fastapi",
      runtimeUrl: env.honeypotRuntimeUrl,
      reason: err.response?.data?.error?.message || err.message || "Honeypot runtime unreachable",
    };
  }
};

const executeLifecycleAction = async ({ decoy, action, params = {}, actorEmail = null }) => {
  if (!decoy || !decoy.decoyId) {
    throw new AppError("Registered decoy record is required for runtime operations", 400);
  }

  if (!ALLOWED_LIFECYCLE_ACTIONS.has(action)) {
    throw new AppError(`Unsupported runtime lifecycle action: ${action}`, 400);
  }

  if (!env.honeypotRuntimeUrl) {
    throw new AppError(
      `HONEYPOT_RUNTIME_URL is not configured. Cannot ${action} "${decoy.decoyId}".`,
      503
    );
  }

  const controlPath = "/api/integration/soc/control";
  const payload = {
    request_id: `soc-ctrl-${crypto.randomUUID()}`,
    command_type: `decoy.${action}`,
    target_decoy_id: decoy.decoyId,
    params,
    requested_by: actorEmail || "soc-backend",
    expires_at: new Date(Date.now() + 60 * 1000).toISOString(),
  };

  try {
    const response = await postSignedWithRetry(controlPath, payload, 2);
    return response.data?.data || response.data;
  } catch (err) {
    if (err.response) {
      const status = err.response.status >= 400 && err.response.status < 600
        ? err.response.status
        : 502;
      const msg =
        err.response.data?.error?.message ||
        err.response.data?.detail ||
        err.response.data?.message ||
        `Honeypot runtime rejected ${action} for "${decoy.decoyId}"`;
      throw new AppError(msg, status);
    }
    throw new AppError(
      `Honeypot runtime is offline or unreachable (${err.message}). Cannot ${action} "${decoy.decoyId}".`,
      503
    );
  }
};

module.exports = {
  getRuntimeStatus,
  executeLifecycleAction,
};
