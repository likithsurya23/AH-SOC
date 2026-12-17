const mongoose = require("mongoose");

const userPreferencesSchema = new mongoose.Schema(
  {
    notifications: {
      threatIntelligence: { type: Boolean, default: true },
      decoyOutages: { type: Boolean, default: true },
      aiResponderAlerts: { type: Boolean, default: true },
    },
    refreshIntervalSeconds: {
      type: Number,
      enum: [15, 30, 60],
      default: 30,
    },
    timeFormat: {
      type: String,
      enum: ["12h", "24h"],
      default: "24h",
    },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: ["admin", "analyst"],
      default: "analyst",
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
    expoPushToken: {
      type: String,
      trim: true,
      default: null,
    },
    preferences: {
      type: userPreferencesSchema,
      default: () => ({}),
    },
  },
  {
    collection: "users",
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.password;
        return ret;
      },
    },
    toObject: {
      transform: (_doc, ret) => {
        delete ret.password;
        return ret;
      },
    },
  }
);

module.exports = mongoose.model("User", userSchema);
