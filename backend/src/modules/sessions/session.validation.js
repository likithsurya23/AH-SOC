const mongoose = require("mongoose");
const AppError = require("../../utils/appError");

const VALID_SERVICES = ["ssh", "http", "database"];
const VALID_SESSION_STATUSES = ["ACTIVE", "COMPLETED", "INTERRUPTED"];
const VALID_CLOSE_STATUSES = ["COMPLETED", "INTERRUPTED"];
const VALID_SOURCE_KINDS = ["operational", "evaluation"];
const VALID_RESPONDER_MODES = ["rule_based", "llm_no_validation", "llm_with_validation"];
const VALID_HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];
const VALID_DB_ENGINES = ["mysql", "postgresql", "mongodb", "sqlite"];

const SENSITIVE_HEADER_KEYS = new Set([
  "authorization",
  "cookie",
  "set-cookie",
  "x-api-key",
  "x-internal-token",
  "x-decoy-heartbeat-token",
]);

const ID_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{2,127}$/;

const boundString = (val, maxLen, fallback = "") => {
  if (val === undefined || val === null) return fallback;
  const str = String(val);
  return str.length > maxLen ? str.slice(0, maxLen) : str;
};

const sanitizeHeaders = (headers) => {
  if (!headers || typeof headers !== "object" || Array.isArray(headers)) return {};
  const result = {};
  for (const [k, v] of Object.entries(headers)) {
    const lower = k.toLowerCase();
    result[k] = SENSITIVE_HEADER_KEYS.has(lower)
      ? "[REDACTED]"
      : boundString(v, 512, "");
  }
  return result;
};

const parseDateParam = (value, fieldName) => {
  if (value === undefined || value === null || value === "") return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    throw new AppError(`Invalid date for "${fieldName}"`, 400);
  }
  return d;
};

const parsePagination = (query = {}) => {
  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? 20 : Number(query.limit);
  if (!Number.isInteger(page) || page < 1) {
    throw new AppError("page must be a positive integer", 400);
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new AppError("limit must be an integer between 1 and 100", 400);
  }
  return { page, limit, skip: (page - 1) * limit };
};

const validateCreateSessionInput = (body = {}) => {
  const {
    sessionId,
    decoyId,
    serviceType,
    sourceIp,
    sourcePort,
    sourceKind,
    evaluationRunId,
    responderModeUsed,
    responderConfigId,
    startedAt,
    metadata,
  } = body;

  if (typeof sessionId !== "string" || !ID_REGEX.test(sessionId.trim())) {
    throw new AppError("Valid sessionId (3-128 safe chars) is required", 400);
  }
  if (typeof decoyId !== "string" || !decoyId.trim()) {
    throw new AppError("decoyId is required", 400);
  }
  if (!VALID_SERVICES.includes(serviceType)) {
    throw new AppError(`serviceType must be one of: ${VALID_SERVICES.join(", ")}`, 400);
  }
  if (typeof sourceIp !== "string" || !sourceIp.trim()) {
    throw new AppError("sourceIp is required", 400);
  }
  if (sourcePort !== undefined && sourcePort !== null) {
    if (!Number.isInteger(sourcePort) || sourcePort < 1 || sourcePort > 65535) {
      throw new AppError("sourcePort must be an integer between 1 and 65535", 400);
    }
  }
  if (sourceKind !== undefined && !VALID_SOURCE_KINDS.includes(sourceKind)) {
    throw new AppError(`sourceKind must be one of: ${VALID_SOURCE_KINDS.join(", ")}`, 400);
  }
  if (responderModeUsed !== undefined && !VALID_RESPONDER_MODES.includes(responderModeUsed)) {
    throw new AppError(`responderModeUsed must be one of: ${VALID_RESPONDER_MODES.join(", ")}`, 400);
  }
  if (evaluationRunId && !mongoose.Types.ObjectId.isValid(evaluationRunId)) {
    throw new AppError("Invalid evaluationRunId", 400);
  }
  if (responderConfigId && !mongoose.Types.ObjectId.isValid(responderConfigId)) {
    throw new AppError("Invalid responderConfigId", 400);
  }

  const parsedStartedAt = parseDateParam(startedAt, "startedAt") || new Date();

  return {
    sessionId: sessionId.trim(),
    decoyId: decoyId.trim(),
    serviceType,
    sourceIp: boundString(sourceIp.trim(), 64),
    sourcePort: sourcePort ?? null,
    sourceKind: sourceKind || "operational",
    evaluationRunId: evaluationRunId || null,
    responderModeUsed: responderModeUsed || "rule_based",
    responderConfigId: responderConfigId || null,
    startedAt: parsedStartedAt,
    lastActivityAt: parsedStartedAt,
    metadata: metadata && typeof metadata === "object" && !Array.isArray(metadata) ? metadata : {},
  };
};

const validateCloseSessionInput = (body = {}) => {
  const status = body.status || "COMPLETED";
  if (!VALID_CLOSE_STATUSES.includes(status)) {
    throw new AppError(`Close status must be one of: ${VALID_CLOSE_STATUSES.join(", ")}`, 400);
  }
  const endedAt = parseDateParam(body.endedAt, "endedAt") || new Date();
  return { status, endedAt };
};

const validateServicePayload = (serviceType, body) => {
  if (serviceType === "ssh") {
    if (!body.ssh || typeof body.ssh !== "object" || Array.isArray(body.ssh)) {
      throw new AppError("ssh payload object is required for ssh events", 400);
    }
    return {
      ssh: {
        command: boundString(body.ssh.command, 4096, ""),
        workingDirectory: boundString(body.ssh.workingDirectory, 512, "/"),
        exitCode: Number.isInteger(body.ssh.exitCode) ? body.ssh.exitCode : 0,
        terminalOutput: boundString(body.ssh.terminalOutput, 16384, ""),
      },
    };
  }

  if (serviceType === "http") {
    if (!body.http || typeof body.http !== "object" || Array.isArray(body.http)) {
      throw new AppError("http payload object is required for http events", 400);
    }
    const method = String(body.http.method || "").toUpperCase();
    if (!VALID_HTTP_METHODS.includes(method)) {
      throw new AppError(`http.method must be one of: ${VALID_HTTP_METHODS.join(", ")}`, 400);
    }
    const statusCode = body.http.statusCode ?? 200;
    if (!Number.isInteger(statusCode) || statusCode < 100 || statusCode > 599) {
      throw new AppError("http.statusCode must be an integer between 100 and 599", 400);
    }
    return {
      http: {
        method,
        path: boundString(body.http.path, 2048, "/"),
        queryParams:
          body.http.queryParams && typeof body.http.queryParams === "object"
            ? body.http.queryParams
            : {},
        headers: sanitizeHeaders(body.http.headers),
        bodySnippet: boundString(body.http.bodySnippet, 8192, ""),
        statusCode,
        responseBodySnippet: boundString(body.http.responseBodySnippet, 8192, ""),
      },
    };
  }

  if (serviceType === "database") {
    if (!body.database || typeof body.database !== "object" || Array.isArray(body.database)) {
      throw new AppError("database payload object is required for database events", 400);
    }
    const engine = body.database.engine || "mysql";
    if (!VALID_DB_ENGINES.includes(engine)) {
      throw new AppError(`database.engine must be one of: ${VALID_DB_ENGINES.join(", ")}`, 400);
    }
    const affectedRows = body.database.affectedRows ?? 0;
    if (!Number.isInteger(affectedRows) || affectedRows < 0) {
      throw new AppError("database.affectedRows must be a non-negative integer", 400);
    }
    return {
      database: {
        engine,
        databaseName: boundString(body.database.databaseName, 256, ""),
        query: boundString(body.database.query, 8192, ""),
        affectedRows,
        simulatedResult: boundString(body.database.simulatedResult, 16384, ""),
      },
    };
  }

  throw new AppError(`Unsupported serviceType: ${serviceType}`, 400);
};

const validateIngestEventInput = (body = {}) => {
  const {
    eventId,
    sequenceNumber,
    serviceType,
    sourceIp,
    timestamp,
    sourceKind,
    evaluationRunId,
    responderMode,
    responderConfigId,
    modelName,
    modelRevision,
    generatedResponse,
    expectedOutcome,
    finalResponse,
    latencyMs,
    validation,
    fallback,
  } = body;

  if (typeof eventId !== "string" || !ID_REGEX.test(eventId.trim())) {
    throw new AppError("Valid eventId (3-128 safe chars) is required", 400);
  }
  if (!Number.isInteger(sequenceNumber) || sequenceNumber < 1) {
    throw new AppError("sequenceNumber must be an integer >= 1", 400);
  }
  if (!VALID_SERVICES.includes(serviceType)) {
    throw new AppError(`serviceType must be one of: ${VALID_SERVICES.join(", ")}`, 400);
  }
  if (typeof sourceIp !== "string" || !sourceIp.trim()) {
    throw new AppError("sourceIp is required", 400);
  }
  if (!VALID_RESPONDER_MODES.includes(responderMode)) {
    throw new AppError(`responderMode must be one of: ${VALID_RESPONDER_MODES.join(", ")}`, 400);
  }
  if (sourceKind !== undefined && !VALID_SOURCE_KINDS.includes(sourceKind)) {
    throw new AppError(`sourceKind must be one of: ${VALID_SOURCE_KINDS.join(", ")}`, 400);
  }
  if (evaluationRunId && !mongoose.Types.ObjectId.isValid(evaluationRunId)) {
    throw new AppError("Invalid evaluationRunId", 400);
  }
  if (responderConfigId && !mongoose.Types.ObjectId.isValid(responderConfigId)) {
    throw new AppError("Invalid responderConfigId", 400);
  }
  if (latencyMs !== undefined && (typeof latencyMs !== "number" || latencyMs < 0 || !Number.isFinite(latencyMs))) {
    throw new AppError("latencyMs must be a non-negative number", 400);
  }

  const servicePayload = validateServicePayload(serviceType, body);
  const parsedTimestamp = parseDateParam(timestamp, "timestamp") || new Date();

  const normalizedValidation = {
    checked: Boolean(validation?.checked),
    valid: validation?.valid ?? null,
    status: ["passed", "failed", "not_applicable"].includes(validation?.status)
      ? validation.status
      : "not_applicable",
    failureReason: validation?.failureReason ? boundString(validation.failureReason, 1024) : null,
    contradictionDetected: Boolean(validation?.contradictionDetected),
  };

  const normalizedFallback = {
    triggered: Boolean(fallback?.triggered),
    reason: fallback?.reason ? boundString(fallback.reason, 1024) : null,
    fallbackMode: ["rule_based", "static", null].includes(fallback?.fallbackMode)
      ? fallback.fallbackMode
      : null,
  };

  return {
    eventId: eventId.trim(),
    sequenceNumber,
    serviceType,
    sourceIp: boundString(sourceIp.trim(), 64),
    timestamp: parsedTimestamp,
    sourceKind: sourceKind || "operational",
    evaluationRunId: evaluationRunId || null,
    responderMode,
    responderConfigId: responderConfigId || null,
    modelName: modelName !== undefined && modelName !== null ? boundString(String(modelName).trim(), 256) : null,
    modelRevision: modelRevision !== undefined && modelRevision !== null ? boundString(String(modelRevision).trim(), 128) : null,
    generatedResponse: boundString(generatedResponse, 16384, ""),
    expectedOutcome: expectedOutcome !== undefined && expectedOutcome !== null ? boundString(expectedOutcome, 4096) : null,
    finalResponse: boundString(finalResponse, 16384, ""),
    latencyMs: latencyMs ?? 0,
    validation: normalizedValidation,
    fallback: normalizedFallback,
    ...servicePayload,
  };
};

const validateSessionListQuery = (query = {}) => {
  const pagination = parsePagination(query);
  const filter = {};

  if (query.serviceType) {
    if (!VALID_SERVICES.includes(query.serviceType)) {
      throw new AppError("Invalid serviceType filter", 400);
    }
    filter.serviceType = query.serviceType;
  }
  if (query.status) {
    if (!VALID_SESSION_STATUSES.includes(query.status)) {
      throw new AppError("Invalid status filter", 400);
    }
    filter.status = query.status;
  }
  if (query.sourceKind) {
    if (!VALID_SOURCE_KINDS.includes(query.sourceKind)) {
      throw new AppError("Invalid sourceKind filter", 400);
    }
    filter.sourceKind = query.sourceKind;
  }
  if (query.q && typeof query.q === "string" && query.q.trim()) {
    const escaped = query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    filter.$or = [{ sessionId: regex }, { sourceIp: regex }];
  }

  const from = parseDateParam(query.from, "from");
  const to = parseDateParam(query.to, "to");
  if (from || to) {
    filter.startedAt = {};
    if (from) filter.startedAt.$gte = from;
    if (to) filter.startedAt.$lte = to;
  }

  return { filter, pagination };
};

const validateEventListQuery = (query = {}) => {
  const pagination = parsePagination(query);
  const filter = {};

  if (query.serviceType) {
    if (!VALID_SERVICES.includes(query.serviceType)) {
      throw new AppError("Invalid serviceType filter", 400);
    }
    filter.serviceType = query.serviceType;
  }
  if (query.responderMode) {
    if (!VALID_RESPONDER_MODES.includes(query.responderMode)) {
      throw new AppError("Invalid responderMode filter", 400);
    }
    filter.responderMode = query.responderMode;
  }
  if (query.sourceKind) {
    if (!VALID_SOURCE_KINDS.includes(query.sourceKind)) {
      throw new AppError("Invalid sourceKind filter", 400);
    }
    filter.sourceKind = query.sourceKind;
  }
  if (query.q && typeof query.q === "string" && query.q.trim()) {
    const escaped = query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    filter.$or = [{ eventId: regex }, { sessionKey: regex }, { sourceIp: regex }];
  }

  const from = parseDateParam(query.from, "from");
  const to = parseDateParam(query.to, "to");
  if (from || to) {
    filter.timestamp = {};
    if (from) filter.timestamp.$gte = from;
    if (to) filter.timestamp.$lte = to;
  }

  return { filter, pagination };
};

module.exports = {
  parsePagination,
  validateCreateSessionInput,
  validateCloseSessionInput,
  validateIngestEventInput,
  validateSessionListQuery,
  validateEventListQuery,
};
