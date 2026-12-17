const SENSITIVE_KEY_PATTERN =
  /^(password|pass|token|authToken|jwt|secret|jwtSecret|authorization|cookie|mongoUri|redisUrl|uri|apiKey)$/i;

function sanitizeString(value) {
  return value
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]")
    .replace(/mongodb(\+srv)?:\/\/[^\s"']+/gi, "mongodb$1://[REDACTED]")
    .replace(/rediss?:\/\/[^\s"']+/gi, "redis://[REDACTED]");
}

function redactValue(value, depth = 0) {
  if (depth > 5) return "[TRUNCATED]";
  if (value === null || value === undefined) return value;

  if (typeof value === "string") {
    return sanitizeString(value);
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, depth + 1));
  }

  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactValue(v, depth + 1);
      }
    }
    return out;
  }

  return value;
}

function emit(level, scope, message, meta) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    scope,
    message: typeof message === "string" ? sanitizeString(message) : String(message),
    ...(meta !== undefined ? { meta: redactValue(meta) } : {}),
  };

  const serialized = JSON.stringify(entry);
  if (level === "error") {
    console.error(serialized);
  } else if (level === "warn") {
    console.warn(serialized);
  } else {
    console.log(serialized);
  }
}

const logger = {
  info(scope, message, meta) {
    emit("info", scope, message, meta);
  },
  warn(scope, message, meta) {
    emit("warn", scope, message, meta);
  },
  error(scope, message, meta) {
    emit("error", scope, message, meta);
  },
};

module.exports = logger;
