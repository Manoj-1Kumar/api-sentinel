const mongoose = require("mongoose");

const endpointSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    url: {
      type: String,
      required: true,
      trim: true,
    },

    method: {
      type: String,
      enum: ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"],
      default: "GET",
    },

    interval: {
      type: Number,
      default: 60,
      min: 30,
    },

    timeout: {
      type: Number,
      default: 10000,
      min: 1000,
      max: 30000,
    },

    expectedStatusCodes: {
      type: [Number],
      default: [200],
    },

    enabled: {
      type: Boolean,
      default: true,
    },

    health: {
      type: String,
      enum: ["UNKNOWN", "UP", "DOWN", "DEGRADED"],
      default: "UNKNOWN",
    },

    consecutiveFailures: {
      type: Number,
      default: 0,
    },

    lastCheckedAt: {
      type: Date,
      default: null,
    },

    lastResponseTime: {
      type: Number,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

endpointSchema.index({ userId: 1, createdAt: -1 });
endpointSchema.index({ enabled: 1, health: 1 });

module.exports = mongoose.model("Endpoint", endpointSchema);