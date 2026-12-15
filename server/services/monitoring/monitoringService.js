const Endpoint = require("../../models/Endpoint");
const CheckResult = require("../../models/CheckResult");
const { emitToUser } = require("../../config/socket");
const { executeHttpCheck } = require("./httpRequestService");
const { detectIncident } = require("../incidents/incidentService");

// Tracks active check promises by endpoint ID to prevent overlapping checks.
const inFlightChecks = new Map();

const formatIncidentPayload = (incident, endpoint) => ({
  _id: incident._id,
  endpointId: {
    _id: endpoint._id,
    name: endpoint.name,
    url: endpoint.url,
    method: endpoint.method,
    health: endpoint.health,
  },
  type: incident.type,
  severity: incident.severity,
  status: incident.status,
  title: incident.title,
  description: incident.description,
  startedAt: incident.startedAt,
  recoveredAt: incident.recoveredAt,
});

const performEndpointCheck = async (endpointId, userId = null) => {
  const query = {
    _id: endpointId,
    enabled: true,
  };

  if (userId) {
    query.userId = userId;
  }

  const endpoint = await Endpoint.findOne(query);

  if (!endpoint) {
    throw new Error("Endpoint not found or monitoring is disabled");
  }

  const result = await executeHttpCheck(endpoint);

  const checkResult = await CheckResult.create({
    endpointId: endpoint._id,
    statusCode: result.statusCode,
    responseTime: result.responseTime,
    outcome: result.outcome,
    errorMessage: result.errorMessage,
  });

  const isSuccess = result.outcome === "SUCCESS";
  const consecutiveFailures = isSuccess ? 0 : endpoint.consecutiveFailures + 1;

  let health;
  if (isSuccess) {
    health = result.responseTime > 2000 ? "DEGRADED" : "UP";
  } else {
    health = consecutiveFailures >= 3 ? "DOWN" : "DEGRADED";
  }

  // Update endpoint health and metrics in MongoDB
  const updatedEndpoint = await Endpoint.findByIdAndUpdate(
    endpoint._id,
    {
      health,
      consecutiveFailures,
      lastCheckedAt: checkResult.checkedAt || new Date(),
      lastResponseTime: result.responseTime,
    },
    { returnDocument: "after" }
  );

  if (!updatedEndpoint) {
    throw new Error("Endpoint was removed during monitoring check");
  }

  // Detect and manage incidents after endpoint state is persisted
  const incidentResult = await detectIncident(updatedEndpoint, result);

  // Emit real-time updates only after all DB writes succeed
  const ownerId = updatedEndpoint.userId.toString();

  emitToUser(ownerId, "endpoint:updated", {
    _id: updatedEndpoint._id,
    id: updatedEndpoint._id,
    name: updatedEndpoint.name,
    url: updatedEndpoint.url,
    method: updatedEndpoint.method,
    interval: updatedEndpoint.interval,
    timeout: updatedEndpoint.timeout,
    expectedStatusCodes: updatedEndpoint.expectedStatusCodes,
    enabled: updatedEndpoint.enabled,
    health: updatedEndpoint.health,
    consecutiveFailures: updatedEndpoint.consecutiveFailures,
    lastCheckedAt: updatedEndpoint.lastCheckedAt,
    lastResponseTime: updatedEndpoint.lastResponseTime,
    latestCheck: {
      _id: checkResult._id,
      statusCode: checkResult.statusCode,
      responseTime: checkResult.responseTime,
      outcome: checkResult.outcome,
      errorMessage: checkResult.errorMessage,
      checkedAt: checkResult.checkedAt,
    },
  });

  if (incidentResult.action === "CREATED" && incidentResult.incident) {
    emitToUser(
      ownerId,
      "incident:created",
      formatIncidentPayload(incidentResult.incident, updatedEndpoint)
    );
  } else if (incidentResult.action === "RESOLVED" && incidentResult.incident) {
    emitToUser(
      ownerId,
      "incident:resolved",
      formatIncidentPayload(incidentResult.incident, updatedEndpoint)
    );
  }

  return {
    endpointId: updatedEndpoint._id,
    name: updatedEndpoint.name,
    health,
    consecutiveFailures,
    ...result,
    checkedAt: checkResult.checkedAt,
    incident: incidentResult,
  };
};

const checkEndpoint = async (endpointId, userId = null, options = {}) => {
  const key = endpointId.toString();

  if (inFlightChecks.has(key)) {
    if (options.skipIfRunning) {
      return null;
    }
    return inFlightChecks.get(key);
  }

  const checkPromise = performEndpointCheck(endpointId, userId).finally(() => {
    inFlightChecks.delete(key);
  });

  inFlightChecks.set(key, checkPromise);
  return checkPromise;
};

const isEndpointCheckRunning = (endpointId) =>
  inFlightChecks.has(endpointId.toString());

module.exports = { checkEndpoint, isEndpointCheckRunning };