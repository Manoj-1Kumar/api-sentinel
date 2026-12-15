jest.mock("../models/Incident", () => ({
  findOne: jest.fn(),
  create: jest.fn(),
}));

jest.mock("../models/Endpoint", () => ({
  findOne: jest.fn(),
  findByIdAndUpdate: jest.fn(),
}));

jest.mock("../models/CheckResult", () => ({
  create: jest.fn(),
}));

jest.mock("../config/socket", () => ({
  emitToUser: jest.fn(),
  getAllowedOrigins: () => ["http://localhost:5173"],
  initSocket: jest.fn(),
  getIO: jest.fn(),
}));

jest.mock("../services/monitoring/httpRequestService", () => ({
  executeHttpCheck: jest.fn(),
  executeSafeHttpRequest: jest.fn(),
}));

const Incident = require("../models/Incident");
const Endpoint = require("../models/Endpoint");
const CheckResult = require("../models/CheckResult");
const { emitToUser } = require("../config/socket");
const { executeHttpCheck } = require("../services/monitoring/httpRequestService");
const { detectIncident } = require("../services/incidents/incidentService");
const { checkEndpoint } = require("../services/monitoring/monitoringService");

describe("Monitoring & Incident Detection Services", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("detectIncident does not create incident before 3 consecutive failures", async () => {
    const res = await detectIncident(
      { _id: "ep1", name: "Auth API", consecutiveFailures: 2 },
      { outcome: "FAILURE" }
    );
    expect(res).toEqual({ action: "NONE", incident: null });
    expect(Incident.create).not.toHaveBeenCalled();
  });

  test("detectIncident creates OPEN incident at 3 consecutive failures and avoids duplicates", async () => {
    Incident.findOne.mockResolvedValueOnce(null);
    const createdDoc = {
      _id: "inc1",
      endpointId: "ep1",
      status: "OPEN",
      type: "OUTAGE",
      severity: "HIGH",
      title: "Auth API is down",
    };
    Incident.create.mockResolvedValueOnce(createdDoc);

    const first = await detectIncident(
      { _id: "ep1", name: "Auth API", consecutiveFailures: 3 },
      { outcome: "FAILURE" }
    );
    expect(first).toEqual({ action: "CREATED", incident: createdDoc });

    // 4th failure finds existing OPEN incident -> no duplicate
    Incident.findOne.mockResolvedValueOnce(createdDoc);
    const second = await detectIncident(
      { _id: "ep1", name: "Auth API", consecutiveFailures: 4 },
      { outcome: "TIMEOUT" }
    );
    expect(second).toEqual({ action: "NONE", incident: null });
    expect(Incident.create).toHaveBeenCalledTimes(1);
  });

  test("detectIncident resolves OPEN incident on recovery check", async () => {
    const openDoc = {
      _id: "inc1",
      endpointId: "ep1",
      status: "OPEN",
      recoveredAt: null,
      save: jest.fn().mockResolvedValue(true),
    };
    Incident.findOne.mockResolvedValueOnce(openDoc);

    const res = await detectIncident(
      { _id: "ep1", name: "Auth API", consecutiveFailures: 0 },
      { outcome: "SUCCESS" }
    );

    expect(res.action).toBe("RESOLVED");
    expect(openDoc.status).toBe("RESOLVED");
    expect(openDoc.recoveredAt).toBeInstanceOf(Date);
    expect(openDoc.save).toHaveBeenCalledTimes(1);
  });

  test("checkEndpoint persists result, updates health, and emits Socket.IO events", async () => {
    const endpoint = {
      _id: "ep1",
      userId: "user1",
      name: "Orders API",
      url: "https://api.example.com/orders",
      method: "GET",
      interval: 60,
      timeout: 5000,
      expectedStatusCodes: [200],
      enabled: true,
      consecutiveFailures: 2,
    };

    Endpoint.findOne.mockResolvedValueOnce(endpoint);
    executeHttpCheck.mockResolvedValueOnce({
      statusCode: 503,
      responseTime: 320,
      outcome: "FAILURE",
      errorMessage: "Unexpected HTTP status: 503",
    });

    CheckResult.create.mockResolvedValueOnce({
      _id: "chk1",
      statusCode: 503,
      responseTime: 320,
      outcome: "FAILURE",
      errorMessage: "Unexpected HTTP status: 503",
      checkedAt: new Date("2026-12-12T10:00:00Z"),
    });

    const updatedEndpoint = {
      ...endpoint,
      health: "DOWN",
      consecutiveFailures: 3,
      lastResponseTime: 320,
      lastCheckedAt: new Date("2026-12-12T10:00:00Z"),
    };
    Endpoint.findByIdAndUpdate.mockResolvedValueOnce(updatedEndpoint);

    Incident.findOne.mockResolvedValueOnce(null);
    const createdIncident = {
      _id: "inc99",
      endpointId: "ep1",
      type: "OUTAGE",
      severity: "HIGH",
      status: "OPEN",
      title: "Orders API is down",
      description: "Endpoint failed 3 consecutive checks.",
      startedAt: new Date("2026-12-12T10:00:00Z"),
      recoveredAt: null,
    };
    Incident.create.mockResolvedValueOnce(createdIncident);

    const checkSummary = await checkEndpoint("ep1", "user1");

    expect(checkSummary.health).toBe("DOWN");
    expect(checkSummary.consecutiveFailures).toBe(3);
    expect(emitToUser).toHaveBeenCalledWith(
      "user1",
      "endpoint:updated",
      expect.objectContaining({ _id: "ep1", health: "DOWN" })
    );
    expect(emitToUser).toHaveBeenCalledWith(
      "user1",
      "incident:created",
      expect.objectContaining({ _id: "inc99", status: "OPEN" })
    );
  });

  test("checkEndpoint marks slow successful response (>2000ms) as DEGRADED", async () => {
    const endpoint = {
      _id: "ep2",
      userId: "user1",
      name: "Slow API",
      url: "https://api.example.com/slow",
      method: "GET",
      enabled: true,
      consecutiveFailures: 0,
    };

    Endpoint.findOne.mockResolvedValueOnce(endpoint);
    executeHttpCheck.mockResolvedValueOnce({
      statusCode: 200,
      responseTime: 2450,
      outcome: "SUCCESS",
      errorMessage: null,
    });
    CheckResult.create.mockResolvedValueOnce({
      _id: "chk2",
      statusCode: 200,
      responseTime: 2450,
      outcome: "SUCCESS",
      errorMessage: null,
      checkedAt: new Date(),
    });
    Endpoint.findByIdAndUpdate.mockResolvedValueOnce({
      ...endpoint,
      health: "DEGRADED",
      consecutiveFailures: 0,
      lastResponseTime: 2450,
    });
    Incident.findOne.mockResolvedValueOnce(null);

    const res = await checkEndpoint("ep2", "user1");
    expect(res.health).toBe("DEGRADED");
    expect(res.consecutiveFailures).toBe(0);
  });
});
