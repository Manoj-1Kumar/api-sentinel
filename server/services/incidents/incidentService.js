const Incident = require("../../models/Incident");

const FAILURE_THRESHOLD = 3;

const detectIncident = async (endpoint, result) => {
  const isSuccess = result.outcome === "SUCCESS";

  if (!isSuccess && endpoint.consecutiveFailures >= FAILURE_THRESHOLD) {
    const existingIncident = await Incident.findOne({
      endpointId: endpoint._id,
      type: "OUTAGE",
      status: "OPEN",
    });

    if (!existingIncident) {
      const incident = await Incident.create({
        endpointId: endpoint._id,
        type: "OUTAGE",
        severity: "HIGH",
        status: "OPEN",
        title: `${endpoint.name} is down`,
        description:
          `Endpoint failed ${endpoint.consecutiveFailures} consecutive checks.`,
      });

      return { action: "CREATED", incident };
    }
  }

  if (isSuccess) {
    const incident = await Incident.findOne({
      endpointId: endpoint._id,
      type: "OUTAGE",
      status: "OPEN",
    });

    if (incident) {
      incident.status = "RESOLVED";
      incident.recoveredAt = new Date();

      await incident.save();

      return { action: "RESOLVED", incident };
    }
  }

  return { action: "NONE", incident: null };
};

module.exports = { detectIncident };