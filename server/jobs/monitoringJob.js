const cron = require("node-cron");

const Endpoint = require("../models/Endpoint");
const {
  checkEndpoint,
  isEndpointCheckRunning,
} = require("../services/monitoring/monitoringService");

const CONCURRENCY_LIMIT = 5;
let isTickRunning = false;
let scheduledTask = null;

/**
 * Run async tasks with bounded concurrency to avoid overwhelming the event loop or network.
 */
const runWithConcurrency = async (items, limit, worker) => {
  const queue = [...items];
  const workerCount = Math.min(limit, queue.length);

  const runners = Array.from({ length: workerCount }, async () => {
    while (queue.length > 0) {
      const item = queue.shift();
      if (item) {
        await worker(item);
      }
    }
  });

  await Promise.all(runners);
};

const runScheduledMonitoringPass = async () => {
  if (isTickRunning) {
    return;
  }

  isTickRunning = true;

  try {
    const now = new Date();

    const candidates = await Endpoint.find({
      enabled: true,
      $or: [
        { lastCheckedAt: null },
        { lastCheckedAt: { $lte: new Date(now.getTime() - 30000) } },
      ],
    })
      .sort({ lastCheckedAt: 1 })
      .limit(100);

    const dueEndpoints = candidates.filter((endpoint) => {
      if (isEndpointCheckRunning(endpoint._id)) {
        return false;
      }

      if (!endpoint.lastCheckedAt) {
        return true;
      }

      const elapsedMs = now.getTime() - endpoint.lastCheckedAt.getTime();
      return elapsedMs >= endpoint.interval * 1000;
    });

    if (dueEndpoints.length === 0) {
      return;
    }

    await runWithConcurrency(
      dueEndpoints,
      CONCURRENCY_LIMIT,
      async (endpoint) => {
        try {
          const result = await checkEndpoint(endpoint._id, null, {
            skipIfRunning: true,
          });

          if (result) {
            console.log(
              `[MONITOR] ${endpoint.name}: ${result.health} (${result.responseTime}ms)`
            );
          }
        } catch (error) {
          console.error(
            `[MONITOR ERROR] ${endpoint.name}:`,
            error.message
          );
        }
      }
    );
  } catch (error) {
    console.error("Monitoring scheduler error:", error.message);
  } finally {
    isTickRunning = false;
  }
};

const startMonitoringJob = () => {
  if (scheduledTask) {
    return scheduledTask;
  }

  console.log("Automatic monitoring scheduler started");

  // Run every 15 seconds to find endpoints whose configured interval has elapsed.
  scheduledTask = cron.schedule("*/15 * * * * *", runScheduledMonitoringPass);
  return scheduledTask;
};

const stopMonitoringJob = () => {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
};

module.exports = {
  startMonitoringJob,
  stopMonitoringJob,
  runScheduledMonitoringPass,
};