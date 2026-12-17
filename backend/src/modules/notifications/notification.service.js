const crypto = require("crypto");
const Notification = require("./notification.model");
const User = require("../users/user.model");
const InteractionEvent = require("../sessions/interactionEvent.model");
const sessionPublisher = require("../sessions/session.publisher");
const logger = require("../../utils/logger");

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const DEFAULT_FALLBACK_THRESHOLD = Math.max(
  1,
  Number(process.env.AI_FALLBACK_ALERT_THRESHOLD || 1)
);

const isValidExpoPushToken = (token) =>
  typeof token === "string" &&
  (token.startsWith("ExponentPushToken[") || token.startsWith("ExpoPushToken["));

const dispatchExpoPush = async (users, { title, description, deepLink }) => {
  const tokens = users
    .map((u) => u.expoPushToken)
    .filter((t) => isValidExpoPushToken(t));
  if (!tokens.length) return;

  try {
    await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        tokens.map((to) => ({
          to,
          sound: "default",
          title,
          body: description,
          data: { deepLink },
        }))
      ),
    });
  } catch (err) {
    logger.warn("Notifications", "Expo push delivery failed", { error: err.message });
  }
};

const notifyUsers = async ({
  category,
  severity = "info",
  title,
  description,
  resourceType = null,
  resourceId = null,
  deepLink = null,
  preferenceKey = null,
  dedupWindowSeconds = 300,
}) => {
  const users = await User.find({})
    .select("_id preferences expoPushToken")
    .lean();
  if (!users.length) return [];

  const eligibleUsers = users.filter((u) => {
    if (!preferenceKey) return true;
    const prefVal = u.preferences?.notifications?.[preferenceKey];
    return prefVal !== false;
  });
  if (!eligibleUsers.length) return [];

  const windowStart = new Date(Date.now() - dedupWindowSeconds * 1000);
  const created = [];
  const pushRecipients = [];

  for (const user of eligibleUsers) {
    if (dedupWindowSeconds > 0 && resourceId) {
      const duplicate = await Notification.exists({
        recipientId: user._id,
        category,
        resourceId,
        title,
        createdAt: { $gte: windowStart },
      });
      if (duplicate) continue;
    }

    const doc = await Notification.create({
      notificationId: `notif-${crypto.randomUUID()}`,
      recipientId: user._id,
      category,
      severity,
      title,
      description,
      resourceType,
      resourceId,
      deepLink,
    });
    created.push(doc);
    pushRecipients.push(user);
    sessionPublisher.publishNotificationCreated(user._id, doc);
  }

  if (pushRecipients.length > 0) {
    void dispatchExpoPush(pushRecipients, { title, description, deepLink });
  }

  return created;
};

const notifyNewIndicator = async (indicator) => {
  return notifyUsers({
    category: "ioc_review",
    severity: "warning",
    title: `New candidate ${indicator.type.toUpperCase()} indicator`,
    description: `${indicator.value} observed on ${indicator.sourceService.toUpperCase()} honeypot`,
    resourceType: "indicator",
    resourceId: indicator.indicatorId,
    deepLink: `/(protected)/threat/${indicator.indicatorId}`,
    preferenceKey: "threatIntelligence",
    dedupWindowSeconds: 300,
  });
};

const notifyDecoyStatusTransition = async ({ decoy, previousStatus, nextStatus }) => {
  if (!decoy || previousStatus === nextStatus) return [];

  if (nextStatus === "offline" || nextStatus === "degraded") {
    return notifyUsers({
      category: "decoy_status",
      severity: nextStatus === "offline" ? "critical" : "warning",
      title: `Decoy ${nextStatus}: ${decoy.name}`,
      description: `${decoy.serviceType.toUpperCase()} decoy (${decoy.decoyId}) transitioned from ${previousStatus} to ${nextStatus}`,
      resourceType: "decoy",
      resourceId: decoy.decoyId,
      deepLink: `/(protected)/decoy/${decoy.decoyId}`,
      preferenceKey: "decoyOutages",
      dedupWindowSeconds: 300,
    });
  }

  if (
    nextStatus === "online" &&
    (previousStatus === "offline" || previousStatus === "degraded")
  ) {
    return notifyUsers({
      category: "decoy_status",
      severity: "info",
      title: `Decoy recovered: ${decoy.name}`,
      description: `${decoy.serviceType.toUpperCase()} decoy (${decoy.decoyId}) is back online`,
      resourceType: "decoy",
      resourceId: decoy.decoyId,
      deepLink: `/(protected)/decoy/${decoy.decoyId}`,
      preferenceKey: "decoyOutages",
      dedupWindowSeconds: 60,
    });
  }

  return [];
};

const notifyAIFallbackThreshold = async (event) => {
  if (!event || event.sourceKind !== "operational") return [];
  const isFailure =
    Boolean(event.fallback?.triggered) || event.validation?.status === "failed";
  if (!isFailure) return [];

  const windowStart = new Date(Date.now() - 5 * 60 * 1000);
  const recentFailures = await InteractionEvent.countDocuments({
    sourceKind: "operational",
    timestamp: { $gte: windowStart },
    $or: [
      { "fallback.triggered": true },
      { "validation.status": "failed" },
    ],
  });

  if (recentFailures < DEFAULT_FALLBACK_THRESHOLD) {
    return [];
  }

  const reason = event.fallback?.reason || event.validation?.failureReason || "Validation/inference fallback";
  return notifyUsers({
    category: "ai_responder",
    severity: "warning",
    title: "AI responder fallback triggered",
    description: `Mode ${event.responderMode} fell back to rule-based (${reason})`,
    resourceType: "responder",
    resourceId: event.sessionKey || event.eventId,
    deepLink: "/(protected)/(tabs)/ai-analysis",
    preferenceKey: "aiResponderAlerts",
    dedupWindowSeconds: 300,
  });
};

const notifySystemAlert = async ({ title, description, severity = "warning", resourceId = "system" }) => {
  return notifyUsers({
    category: "system_alert",
    severity,
    title,
    description,
    resourceType: "system",
    resourceId,
    deepLink: "/(protected)/(tabs)/home",
    dedupWindowSeconds: 300,
  });
};

module.exports = {
  notifyUsers,
  notifyNewIndicator,
  notifyDecoyStatusTransition,
  notifyAIFallbackThreshold,
  notifySystemAlert,
};
