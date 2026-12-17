const AppError = require("../../utils/appError");

const ALLOWED_LIFECYCLE_ACTIONS = new Set(["start", "stop", "restart"]);

/**
 * Decoy runtime adapter boundary for future Docker container orchestration.
 *
 * Security invariants:
 * - Never exposes the Docker socket or container daemon to API callers.
 * - Never accepts shell commands, container images, or host filesystem mounts.
 * - Restricts lifecycle operations to explicitly registered honeypot decoys.
 * - Returns 503 Service Unavailable until real Docker orchestration is integrated.
 */
const getRuntimeStatus = () => ({
  available: false,
  driver: "docker",
  reason: "Decoy runtime integration is not implemented",
});

const executeLifecycleAction = async ({ decoy, action }) => {
  if (!decoy || !decoy.decoyId) {
    throw new AppError("Registered decoy record is required for runtime operations", 400);
  }

  if (!ALLOWED_LIFECYCLE_ACTIONS.has(action)) {
    throw new AppError(`Unsupported runtime lifecycle action: ${action}`, 400);
  }

  // Runtime orchestration is intentionally not implemented yet.
  // Never fabricate a successful start, stop, or restart response.
  throw new AppError(
    `Decoy runtime integration is not implemented. Cannot ${action} "${decoy.decoyId}" at this time.`,
    503
  );
};

module.exports = {
  getRuntimeStatus,
  executeLifecycleAction,
};
