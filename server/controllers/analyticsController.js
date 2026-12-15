const mongoose = require("mongoose");
const Endpoint = require("../models/Endpoint");
const CheckResult = require("../models/CheckResult");
const Incident = require("../models/Incident");

const getStartDate = (range) => {
  const now = new Date();

  switch (range) {
    case "7d":
      return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    case "30d":
      return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    case "24h":
    default:
      return new Date(now.getTime() - 24 * 60 * 60 * 1000);
  }
};

const calculateAnalytics = async (endpointIds, startDate) => {
  if (!endpointIds.length) {
    return {
      totalChecks: 0,
      successfulChecks: 0,
      failedChecks: 0,
      timeoutChecks: 0,
      averageResponseTime: null,
      uptime: null,
    };
  }

  const results = await CheckResult.aggregate([
    {
      $match: {
        endpointId: { $in: endpointIds },
        checkedAt: { $gte: startDate },
      },
    },
    {
      $group: {
        _id: null,
        totalChecks: { $sum: 1 },
        successfulChecks: {
          $sum: {
            $cond: [{ $eq: ["$outcome", "SUCCESS"] }, 1, 0],
          },
        },
        failedChecks: {
          $sum: {
            $cond: [{ $eq: ["$outcome", "FAILURE"] }, 1, 0],
          },
        },
        timeoutChecks: {
          $sum: {
            $cond: [{ $eq: ["$outcome", "TIMEOUT"] }, 1, 0],
          },
        },
        averageResponseTime: {
          $avg: "$responseTime",
        },
      },
    },
  ]);

  const stats = results[0] || {
    totalChecks: 0,
    successfulChecks: 0,
    failedChecks: 0,
    timeoutChecks: 0,
    averageResponseTime: null,
  };

  // Uptime is explicitly calculated from recorded check samples (successful / total recorded checks).
  const uptime =
    stats.totalChecks > 0
      ? Number(((stats.successfulChecks / stats.totalChecks) * 100).toFixed(2))
      : null;

  const averageResponseTime =
    stats.averageResponseTime !== null && stats.averageResponseTime !== undefined
      ? Math.round(stats.averageResponseTime)
      : null;

  return {
    totalChecks: stats.totalChecks,
    successfulChecks: stats.successfulChecks,
    failedChecks: stats.failedChecks,
    timeoutChecks: stats.timeoutChecks,
    averageResponseTime,
    uptime,
  };
};

const calculateTrend = async (endpointIds, startDate, range) => {
  if (!endpointIds.length) {
    return [];
  }

  const dateFormat = range === "24h" ? "%Y-%m-%dT%H:00" : "%Y-%m-%d";

  const buckets = await CheckResult.aggregate([
    {
      $match: {
        endpointId: { $in: endpointIds },
        checkedAt: { $gte: startDate },
      },
    },
    {
      $group: {
        _id: {
          $dateToString: {
            format: dateFormat,
            date: "$checkedAt",
          },
        },
        totalChecks: { $sum: 1 },
        successfulChecks: {
          $sum: {
            $cond: [{ $eq: ["$outcome", "SUCCESS"] }, 1, 0],
          },
        },
        failedChecks: {
          $sum: {
            $cond: [{ $ne: ["$outcome", "SUCCESS"] }, 1, 0],
          },
        },
        timeoutChecks: {
          $sum: {
            $cond: [{ $eq: ["$outcome", "TIMEOUT"] }, 1, 0],
          },
        },
        avgResponseTime: { $avg: "$responseTime" },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  return buckets.map((bucket) => ({
    bucket: bucket._id,
    totalChecks: bucket.totalChecks,
    successfulChecks: bucket.successfulChecks,
    failedChecks: bucket.failedChecks,
    timeoutChecks: bucket.timeoutChecks,
    avgResponseTime:
      bucket.avgResponseTime !== null && bucket.avgResponseTime !== undefined
        ? Math.round(bucket.avgResponseTime)
        : 0,
  }));
};

// GET /api/analytics/overview
const getOverview = async (req, res, next) => {
  try {
    const range = req.query.range || "24h";

    if (!["24h", "7d", "30d"].includes(range)) {
      return res.status(400).json({
        success: false,
        message: "Range must be 24h, 7d, or 30d",
      });
    }

    const endpoints = await Endpoint.find({
      userId: req.user.id,
    });

    const endpointIds = endpoints.map((endpoint) => endpoint._id);
    const startDate = getStartDate(range);

    const [analytics, trend, openIncidents] = await Promise.all([
      calculateAnalytics(endpointIds, startDate),
      calculateTrend(endpointIds, startDate, range),
      Incident.countDocuments({
        endpointId: { $in: endpointIds },
        status: "OPEN",
      }),
    ]);

    const health = {
      totalEndpoints: endpoints.length,
      healthy: endpoints.filter((e) => e.health === "UP").length,
      down: endpoints.filter((e) => e.health === "DOWN").length,
      degraded: endpoints.filter((e) => e.health === "DEGRADED").length,
      unknown: endpoints.filter((e) => e.health === "UNKNOWN").length,
    };

    res.status(200).json({
      success: true,
      range,
      health,
      monitoring: analytics,
      trend,
      openIncidents,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/analytics/:id
const getEndpointAnalytics = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid endpoint ID",
      });
    }

    const endpoint = await Endpoint.findOne({
      _id: id,
      userId: req.user.id,
    });

    if (!endpoint) {
      return res.status(404).json({
        success: false,
        message: "Endpoint not found",
      });
    }

    const range = req.query.range || "24h";

    if (!["24h", "7d", "30d"].includes(range)) {
      return res.status(400).json({
        success: false,
        message: "Range must be 24h, 7d, or 30d",
      });
    }

    const startDate = getStartDate(range);
    const [analytics, trend] = await Promise.all([
      calculateAnalytics([endpoint._id], startDate),
      calculateTrend([endpoint._id], startDate, range),
    ]);

    res.status(200).json({
      success: true,
      endpoint: {
        id: endpoint._id,
        name: endpoint.name,
        health: endpoint.health,
      },
      range,
      analytics,
      trend,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getOverview,
  getEndpointAnalytics,
};