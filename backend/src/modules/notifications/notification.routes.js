const express = require("express");
const { protect, requireAdmin } = require("../../middleware/authMiddleware");
const Notification = require("./notification.model");
const User = require("../users/user.model");
const sessionPublisher = require("../sessions/session.publisher");
const logger = require("../../utils/logger");

const router = express.Router();

router.use(protect);

router.get("/unread-count", async (req, res) => {
  try {
    const unreadCount = await Notification.countDocuments({
      recipientId: req.user._id,
      isRead: false,
    });
    res.json({ unreadCount });
  } catch (error) {
    logger.error("Notifications", "Unread count failed", { error: error.message });
    res.status(500).json({ message: "Failed to load unread notification count" });
  }
});

router.post("/push-token", async (req, res) => {
  try {
    const token = typeof req.body?.expoPushToken === "string" ? req.body.expoPushToken.trim() : "";
    if (!token || (!token.startsWith("ExponentPushToken[") && !token.startsWith("ExpoPushToken["))) {
      return res.status(400).json({ message: "Valid Expo push token is required" });
    }
    await User.findByIdAndUpdate(req.user._id, { $set: { expoPushToken: token } });
    res.json({ message: "Push token registered successfully" });
  } catch (error) {
    logger.error("Notifications", "Register push token failed", { error: error.message });
    res.status(500).json({ message: "Failed to register push token" });
  }
});

router.get("/", async (req, res) => {
  try {
    const filterParam = (req.query?.filter || "all").toLowerCase();
    const query = { recipientId: req.user._id };
    if (filterParam === "unread") {
      query.isRead = false;
    }

    const [notifications, unreadCount] = await Promise.all([
      Notification.find(query).sort({ createdAt: -1 }).limit(100).lean(),
      Notification.countDocuments({ recipientId: req.user._id, isRead: false }),
    ]);

    res.json({
      message: "Notifications retrieved successfully",
      notifications,
      unreadCount,
    });
  } catch (error) {
    logger.error("Notifications", "List notifications failed", { error: error.message });
    res.status(500).json({ message: "Failed to load notifications" });
  }
});

router.patch("/read-all", async (req, res) => {
  try {
    const now = new Date();
    const result = await Notification.updateMany(
      { recipientId: req.user._id, isRead: false },
      { $set: { isRead: true, readAt: now } }
    );
    sessionPublisher.publishNotificationReadAll(req.user._id);
    res.json({
      message: "All notifications marked as read",
      modifiedCount: result.modifiedCount ?? 0,
    });
  } catch (error) {
    logger.error("Notifications", "Mark all read failed", { error: error.message });
    res.status(500).json({ message: "Failed to mark all notifications as read" });
  }
});

router.patch("/:notificationId/read", async (req, res) => {
  try {
    const updated = await Notification.findOneAndUpdate(
      { notificationId: req.params.notificationId, recipientId: req.user._id },
      { $set: { isRead: true, readAt: new Date() } },
      { returnDocument: "after" }
    ).lean();

    if (!updated) {
      return res.status(404).json({ message: "Notification not found" });
    }
    sessionPublisher.publishNotificationRead(req.user._id, updated.notificationId);
    res.json({
      message: "Notification marked as read",
      notification: updated,
    });
  } catch (error) {
    logger.error("Notifications", "Mark read failed", { error: error.message });
    res.status(500).json({ message: "Failed to mark notification as read" });
  }
});

router.delete("/", async (req, res) => {
  try {
    const result = await Notification.deleteMany({ recipientId: req.user._id });
    res.json({
      message: "Notifications cleared successfully",
      deletedCount: result.deletedCount ?? 0,
    });
  } catch (error) {
    logger.error("Notifications", "Clear notifications failed", { error: error.message });
    res.status(500).json({ message: "Failed to clear notifications" });
  }
});

module.exports = router;
