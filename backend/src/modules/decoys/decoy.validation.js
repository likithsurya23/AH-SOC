const AppError = require("../../utils/appError");

const VALID_SERVICE_TYPES = ["ssh", "http", "database"];
const VALID_STATUSES = ["online", "offline", "degraded", "not_configured"];
const VALID_HEARTBEAT_STATUSES = ["online", "offline", "degraded"];
const VALID_ENVIRONMENTS = ["production", "staging", "lab"];

const PROTOCOL_BY_SERVICE = {
  ssh: ["tcp"],
  http: ["http", "https"],
  database: ["postgresql", "mysql", "mongodb", "tcp"],
};

const DEFAULT_PROTOCOL_BY_SERVICE = {
  ssh: "tcp",
  http: "http",
  database: "mysql",
};

const ALLOWED_SERVICE_CONFIG_KEYS = {
  ssh: new Set([
    "banner",
    "osProfile",
    "maxAuthAttempts",
    "allowPasswordAuth",
    "portForwardingDisabled",
  ]),
  http: new Set([
    "serverHeader",
    "title",
    "exposedEndpoints",
    "tlsEnabled",
  ]),
  database: new Set([
    "engine",
    "versionBanner",
    "databaseName",
    "requireAuth",
  ]),
};

const FORBIDDEN_RUNTIME_KEYS = new Set([
  "command",
  "commands",
  "shell",
  "exec",
  "image",
  "dockerImage",
  "mounts",
  "volumes",
  "binds",
  "dockerSocket",
  "privileged",
  "entrypoint",
]);

const DECOY_ID_REGEX = /^[a-z0-9][a-z0-9-]{2,63}$/;
const CONTAINER_NAME_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{1,63}$/;

const assertNoForbiddenKeys = (obj) => {
  if (!obj || typeof obj !== "object") return;
  for (const key of Object.keys(obj)) {
    if (FORBIDDEN_RUNTIME_KEYS.has(key)) {
      throw new AppError(
        `Forbidden field "${key}": arbitrary commands, container images, and host mounts are not permitted`,
        400
      );
    }
  }
};

const validatePort = (port) => {
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new AppError("Port must be an integer between 1 and 65535", 400);
  }
  return port;
};

const validateProtocol = (serviceType, protocol) => {
  if (protocol === undefined) return DEFAULT_PROTOCOL_BY_SERVICE[serviceType];
  const allowed = PROTOCOL_BY_SERVICE[serviceType] || [];
  if (!allowed.includes(protocol)) {
    throw new AppError(
      `Invalid protocol "${protocol}" for service type "${serviceType}". Allowed: ${allowed.join(", ")}`,
      400
    );
  }
  return protocol;
};

const validateServiceConfig = (serviceType, serviceConfig) => {
  if (serviceConfig === undefined) return {};
  if (typeof serviceConfig !== "object" || serviceConfig === null || Array.isArray(serviceConfig)) {
    throw new AppError("serviceConfig must be a plain object", 400);
  }

  assertNoForbiddenKeys(serviceConfig);

  const allowedKeys = ALLOWED_SERVICE_CONFIG_KEYS[serviceType];
  const sanitized = {};

  for (const [key, value] of Object.entries(serviceConfig)) {
    if (!allowedKeys.has(key)) {
      throw new AppError(
        `Unsupported serviceConfig key "${key}" for service type "${serviceType}"`,
        400
      );
    }
    sanitized[key] = value;
  }

  if (serviceType === "ssh" && sanitized.maxAuthAttempts !== undefined) {
    if (!Number.isInteger(sanitized.maxAuthAttempts) || sanitized.maxAuthAttempts < 1 || sanitized.maxAuthAttempts > 20) {
      throw new AppError("ssh.maxAuthAttempts must be an integer between 1 and 20", 400);
    }
  }

  if (serviceType === "database" && sanitized.engine !== undefined) {
    if (!["mysql", "postgresql", "mongodb"].includes(sanitized.engine)) {
      throw new AppError("database.engine must be mysql, postgresql, or mongodb", 400);
    }
  }

  return sanitized;
};

const validateContainerName = (containerName) => {
  if (containerName === undefined || containerName === null || containerName === "") {
    return null;
  }
  if (typeof containerName !== "string" || !CONTAINER_NAME_REGEX.test(containerName.trim())) {
    throw new AppError(
      "containerName must be 2-64 characters of letters, numbers, dots, underscores, or hyphens",
      400
    );
  }
  return containerName.trim();
};

const validateListDecoysQuery = (query = {}) => {
  const filter = {};
  if (query.serviceType !== undefined && query.serviceType !== "") {
    if (!VALID_SERVICE_TYPES.includes(query.serviceType)) {
      throw new AppError("Invalid serviceType filter", 400);
    }
    filter.serviceType = query.serviceType;
  }
  if (query.status !== undefined && query.status !== "") {
    if (!VALID_STATUSES.includes(query.status)) {
      throw new AppError("Invalid status filter", 400);
    }
    filter.status = query.status;
  }
  return filter;
};

const validateCreateDecoyInput = (body = {}) => {
  assertNoForbiddenKeys(body);

  const {
    decoyId,
    name,
    serviceType,
    port,
    host,
    protocol,
    environment,
    containerName,
    serviceConfig,
  } = body;

  if (typeof decoyId !== "string" || !DECOY_ID_REGEX.test(decoyId.trim())) {
    throw new AppError(
      "decoyId must be 3-64 lowercase alphanumeric characters or hyphens",
      400
    );
  }

  if (typeof name !== "string" || !name.trim()) {
    throw new AppError("Decoy name is required", 400);
  }

  if (!VALID_SERVICE_TYPES.includes(serviceType)) {
    throw new AppError(
      `serviceType must be one of: ${VALID_SERVICE_TYPES.join(", ")}`,
      400
    );
  }

  const validatedPort = validatePort(port);
  const validatedProtocol = validateProtocol(serviceType, protocol);

  if (environment !== undefined && !VALID_ENVIRONMENTS.includes(environment)) {
    throw new AppError(
      `environment must be one of: ${VALID_ENVIRONMENTS.join(", ")}`,
      400
    );
  }

  if (host !== undefined && (typeof host !== "string" || !host.trim())) {
    throw new AppError("host must be a non-empty string", 400);
  }

  return {
    decoyId: decoyId.trim(),
    name: name.trim(),
    serviceType,
    status: "offline",
    port: validatedPort,
    host: host ? host.trim() : "0.0.0.0",
    protocol: validatedProtocol,
    environment: environment || "lab",
    containerName: validateContainerName(containerName),
    serviceConfig: validateServiceConfig(serviceType, serviceConfig),
  };
};

const validateUpdateDecoyConfigInput = (body = {}, existingServiceType) => {
  assertNoForbiddenKeys(body);

  const updates = {};

  if (body.name !== undefined) {
    if (typeof body.name !== "string" || !body.name.trim()) {
      throw new AppError("Decoy name must be a non-empty string", 400);
    }
    updates.name = body.name.trim();
  }

  if (body.port !== undefined) {
    updates.port = validatePort(body.port);
  }

  if (body.host !== undefined) {
    if (typeof body.host !== "string" || !body.host.trim()) {
      throw new AppError("host must be a non-empty string", 400);
    }
    updates.host = body.host.trim();
  }

  if (body.protocol !== undefined) {
    updates.protocol = validateProtocol(existingServiceType, body.protocol);
  }

  if (body.environment !== undefined) {
    if (!VALID_ENVIRONMENTS.includes(body.environment)) {
      throw new AppError(
        `environment must be one of: ${VALID_ENVIRONMENTS.join(", ")}`,
        400
      );
    }
    updates.environment = body.environment;
  }

  if (body.containerName !== undefined) {
    updates.containerName = validateContainerName(body.containerName);
  }

  if (body.serviceConfig !== undefined) {
    updates.serviceConfig = validateServiceConfig(existingServiceType, body.serviceConfig);
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError("At least one valid configuration field must be provided", 400);
  }

  return updates;
};

const validateHeartbeatInput = (body = {}) => {
  assertNoForbiddenKeys(body);

  const { status, uptimeSeconds, activeSessionsCount, totalInteractionsCount } = body;

  if (!VALID_HEARTBEAT_STATUSES.includes(status)) {
    throw new AppError(
      `Heartbeat status must be one of: ${VALID_HEARTBEAT_STATUSES.join(", ")}`,
      400
    );
  }

  const result = { status };

  if (uptimeSeconds !== undefined) {
    if (typeof uptimeSeconds !== "number" || uptimeSeconds < 0 || !Number.isFinite(uptimeSeconds)) {
      throw new AppError("uptimeSeconds must be a non-negative number", 400);
    }
    result.uptimeSeconds = Math.floor(uptimeSeconds);
  }

  if (activeSessionsCount !== undefined) {
    if (!Number.isInteger(activeSessionsCount) || activeSessionsCount < 0) {
      throw new AppError("activeSessionsCount must be a non-negative integer", 400);
    }
    result.activeSessionsCount = activeSessionsCount;
  }

  if (totalInteractionsCount !== undefined) {
    if (!Number.isInteger(totalInteractionsCount) || totalInteractionsCount < 0) {
      throw new AppError("totalInteractionsCount must be a non-negative integer", 400);
    }
    result.totalInteractionsCount = totalInteractionsCount;
  }

  return result;
};

const validateLifecycleTransition = (currentStatus, action) => {
  if (action === "start") {
    if (currentStatus === "online") {
      throw new AppError("Decoy is already online", 409);
    }
    if (currentStatus === "not_configured") {
      throw new AppError("Decoy must be configured before starting", 409);
    }
    return;
  }

  if (action === "stop") {
    if (currentStatus === "offline") {
      throw new AppError("Decoy is already offline", 409);
    }
    if (currentStatus === "not_configured") {
      throw new AppError("Decoy is not configured", 409);
    }
    return;
  }

  if (action === "restart") {
    if (currentStatus === "offline") {
      throw new AppError("Cannot restart an offline decoy; start it instead", 409);
    }
    if (currentStatus === "not_configured") {
      throw new AppError("Decoy is not configured", 409);
    }
    return;
  }

  throw new AppError(`Unsupported lifecycle action: ${action}`, 400);
};

module.exports = {
  validateListDecoysQuery,
  validateCreateDecoyInput,
  validateUpdateDecoyConfigInput,
  validateHeartbeatInput,
  validateLifecycleTransition,
};
