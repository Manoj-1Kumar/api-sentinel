process.env.JWT_SECRET = "test-jwt-secret-key-for-jest";
process.env.NODE_ENV = "test";

const request = require("supertest");
const mongoose = require("mongoose");

// In-memory mock stores so Supertest runs deterministically without external MongoDB
const users = [];
const endpoints = [];
const checkResults = [];
const incidents = [];

const makeId = () => new mongoose.Types.ObjectId().toString();

jest.mock("../models/User", () => ({
  findOne: jest.fn(({ email }) => {
    const found = users.find((u) => u.email === email);
    return {
      select: jest.fn().mockResolvedValue(found || null),
      then: (resolve) => resolve(found || null),
    };
  }),
  findById: jest.fn((id) =>
    Promise.resolve(users.find((u) => u._id === id.toString()) || null)
  ),
  create: jest.fn(async (data) => {
    const doc = {
      _id: makeId(),
      role: "user",
      createdAt: new Date(),
      ...data,
    };
    users.push(doc);
    return doc;
  }),
}));

jest.mock("../models/Endpoint", () => ({
  create: jest.fn(async (data) => {
    const doc = {
      _id: makeId(),
      method: "GET",
      interval: 60,
      timeout: 10000,
      expectedStatusCodes: [200],
      enabled: true,
      health: "UNKNOWN",
      consecutiveFailures: 0,
      lastCheckedAt: null,
      lastResponseTime: null,
      createdAt: new Date(),
      ...data,
      userId: data.userId.toString(),
    };
    endpoints.push(doc);
    return doc;
  }),
  find: jest.fn((query = {}) => {
    const matched = endpoints.filter(
      (e) => !query.userId || e.userId === query.userId.toString()
    );
    return {
      sort: jest.fn().mockResolvedValue([...matched].reverse()),
      select: jest.fn().mockResolvedValue(matched),
      then: (resolve) => resolve(matched),
    };
  }),
  findOne: jest.fn(async (query = {}) => {
    return (
      endpoints.find((e) => {
        if (query._id && e._id !== query._id.toString()) return false;
        if (query.userId && e.userId !== query.userId.toString()) return false;
        if (query.enabled !== undefined && e.enabled !== query.enabled) return false;
        return true;
      }) || null
    );
  }),
  findOneAndUpdate: jest.fn(async (query, update) => {
    const idx = endpoints.findIndex(
      (e) =>
        e._id === query._id.toString() &&
        e.userId === query.userId.toString()
    );
    if (idx === -1) return null;
    endpoints[idx] = { ...endpoints[idx], ...update };
    return endpoints[idx];
  }),
  findOneAndDelete: jest.fn(async (query) => {
    const idx = endpoints.findIndex(
      (e) =>
        e._id === query._id.toString() &&
        e.userId === query.userId.toString()
    );
    if (idx === -1) return null;
    const [removed] = endpoints.splice(idx, 1);
    return removed;
  }),
  findByIdAndUpdate: jest.fn(async (id, update) => {
    const idx = endpoints.findIndex((e) => e._id === id.toString());
    if (idx === -1) return null;
    endpoints[idx] = { ...endpoints[idx], ...update };
    return endpoints[idx];
  }),
}));

jest.mock("../models/CheckResult", () => ({
  create: jest.fn(async (data) => {
    const doc = {
      _id: makeId(),
      checkedAt: new Date(),
      ...data,
      endpointId: data.endpointId.toString(),
    };
    checkResults.push(doc);
    return doc;
  }),
  find: jest.fn(({ endpointId }) => {
    const matched = checkResults
      .filter((c) => c.endpointId === endpointId.toString())
      .reverse();
    return {
      sort: () => ({
        skip: (s) => ({
          limit: (l) => Promise.resolve(matched.slice(s, s + l)),
        }),
      }),
    };
  }),
  countDocuments: jest.fn(async ({ endpointId }) =>
    checkResults.filter((c) => c.endpointId === endpointId.toString()).length
  ),
  deleteMany: jest.fn(async ({ endpointId }) => {
    for (let i = checkResults.length - 1; i >= 0; i -= 1) {
      if (checkResults[i].endpointId === endpointId.toString()) {
        checkResults.splice(i, 1);
      }
    }
  }),
  aggregate: jest.fn(async (pipeline) => {
    const match = pipeline[0].$match;
    const ids = match.endpointId.$in.map((id) => id.toString());
    const start = match.checkedAt.$gte;
    const rows = checkResults.filter(
      (c) => ids.includes(c.endpointId) && c.checkedAt >= start
    );
    if (pipeline[1].$group._id === null) {
      if (!rows.length) return [];
      const successfulChecks = rows.filter((r) => r.outcome === "SUCCESS").length;
      const failedChecks = rows.filter((r) => r.outcome === "FAILURE").length;
      const timeoutChecks = rows.filter((r) => r.outcome === "TIMEOUT").length;
      const times = rows
        .map((r) => r.responseTime)
        .filter((v) => typeof v === "number");
      const averageResponseTime = times.length
        ? times.reduce((a, b) => a + b, 0) / times.length
        : null;
      return [
        {
          _id: null,
          totalChecks: rows.length,
          successfulChecks,
          failedChecks,
          timeoutChecks,
          averageResponseTime,
        },
      ];
    }
    return [];
  }),
}));

jest.mock("../models/Incident", () => ({
  findOne: jest.fn(async (query) => {
    return (
      incidents.find((i) => {
        if (query.endpointId && i.endpointId !== query.endpointId.toString())
          return false;
        if (query.type && i.type !== query.type) return false;
        if (query.status && i.status !== query.status) return false;
        return true;
      }) || null
    );
  }),
  create: jest.fn(async (data) => {
    const doc = {
      _id: makeId(),
      startedAt: new Date(),
      recoveredAt: null,
      ...data,
      endpointId: data.endpointId.toString(),
      save: async function save() {
        return this;
      },
    };
    incidents.push(doc);
    return doc;
  }),
  find: jest.fn((query = {}) => {
    const ids = query.endpointId?.$in
      ? query.endpointId.$in.map((id) => id.toString())
      : [query.endpointId?.toString()];
    const matched = incidents
      .filter((i) => {
        if (!ids.includes(i.endpointId)) return false;
        if (query.status && i.status !== query.status) return false;
        return true;
      })
      .map((i) => {
        const ep = endpoints.find((e) => e._id === i.endpointId);
        return {
          ...i,
          endpointId: ep
            ? { _id: ep._id, name: ep.name, url: ep.url, method: ep.method, health: ep.health }
            : i.endpointId,
        };
      });
    return {
      populate: () => ({
        sort: jest.fn().mockResolvedValue([...matched].reverse()),
      }),
    };
  }),
  findById: jest.fn((id) => ({
    populate: jest.fn(async () => {
      const inc = incidents.find((i) => i._id === id.toString());
      if (!inc) return null;
      const ep = endpoints.find((e) => e._id === inc.endpointId);
      return {
        ...inc,
        endpointId: ep
          ? {
              _id: ep._id,
              name: ep.name,
              url: ep.url,
              method: ep.method,
              health: ep.health,
              userId: ep.userId,
            }
          : null,
      };
    }),
  })),
  countDocuments: jest.fn(async (query) => {
    const ids = query.endpointId.$in.map((id) => id.toString());
    return incidents.filter(
      (i) => ids.includes(i.endpointId) && i.status === query.status
    ).length;
  }),
  deleteMany: jest.fn(async ({ endpointId }) => {
    for (let i = incidents.length - 1; i >= 0; i -= 1) {
      if (incidents[i].endpointId === endpointId.toString()) {
        incidents.splice(i, 1);
      }
    }
  }),
}));

jest.mock("../services/safeUrlService", () => ({
  validatePublicUrl: jest.fn(async (urlString) => {
    const parsed = new URL(urlString);
    if (
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "169.254.169.254"
    ) {
      throw new Error("Local or internal addresses are not allowed");
    }
    return {
      parsedUrl: parsed,
      hostname: parsed.hostname,
      address: "93.184.216.34",
      family: 4,
    };
  }),
}));

jest.mock("../services/monitoring/httpRequestService", () => ({
  MAX_REQUEST_BYTES: 512 * 1024,
  executeHttpCheck: jest.fn(),
  executeSafeHttpRequest: jest.fn(),
}));

const app = require("../app");
const {
  executeHttpCheck,
  executeSafeHttpRequest,
} = require("../services/monitoring/httpRequestService");

describe("API Sentinel Backend Integration Tests", () => {
  let tokenA;
  let tokenB;
  let endpointId;

  beforeEach(() => {
    executeHttpCheck.mockReset();
    executeSafeHttpRequest.mockReset();
  });

  test("GET /api/health returns 200", async () => {
    const res = await request(app).get("/api/health");
    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
  });

  test("Auth: register, duplicate prevention, login, invalid credentials, protected /me", async () => {
    const badReg = await request(app)
      .post("/api/auth/register")
      .send({ name: "A", email: "bad", password: "123" });
    expect(badReg.statusCode).toBe(400);

    const regA = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Alice Security",
        email: "alice@example.com",
        password: "Password123!",
      });
    expect(regA.statusCode).toBe(201);
    expect(regA.body.token).toBeTruthy();
    tokenA = regA.body.token;

    const dup = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Alice Duplicate",
        email: "alice@example.com",
        password: "Password123!",
      });
    expect(dup.statusCode).toBe(409);

    const regB = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Bob User",
        email: "bob@example.com",
        password: "Password123!",
      });
    tokenB = regB.body.token;

    const badLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "alice@example.com", password: "WrongPassword" });
    expect(badLogin.statusCode).toBe(401);

    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: "alice@example.com", password: "Password123!" });
    expect(loginRes.statusCode).toBe(200);
    expect(loginRes.body.token).toBeTruthy();

    const unauthMe = await request(app).get("/api/auth/me");
    expect(unauthMe.statusCode).toBe(401);

    const meRes = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(meRes.statusCode).toBe(200);
    expect(meRes.body.user.email).toBe("alice@example.com");
  });

  test("Endpoints: validation, SSRF blocking, CRUD, and user ownership enforcement", async () => {
    // Invalid input (tests that validation runs BEFORE validatePublicUrl!)
    const invalidRes = await request(app)
      .post("/api/endpoints")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "X" });
    expect(invalidRes.statusCode).toBe(400);

    // SSRF localhost blocked
    const ssrfRes = await request(app)
      .post("/api/endpoints")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        name: "Internal Metadata",
        url: "http://169.254.169.254/latest/meta-data/",
      });
    expect(ssrfRes.statusCode).toBe(400);

    // Create valid endpoint for Alice
    const createRes = await request(app)
      .post("/api/endpoints")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        name: "Public Service",
        url: "https://api.example.com/health",
        method: "GET",
        interval: 60,
        timeout: 5000,
        expectedStatusCodes: [200],
      });
    expect(createRes.statusCode).toBe(201);
    endpointId = createRes.body.endpoint._id;

    // Bob cannot view, update, or delete Alice's endpoint
    const bobGet = await request(app)
      .get(`/api/endpoints/${endpointId}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(bobGet.statusCode).toBe(404);

    const bobPatch = await request(app)
      .patch(`/api/endpoints/${endpointId}`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ name: "Hijacked" });
    expect(bobPatch.statusCode).toBe(404);

    // Malformed ObjectId returns 400
    const badId = await request(app)
      .get("/api/endpoints/not-an-id")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(badId.statusCode).toBe(400);

    // Alice updates endpoint
    const patchRes = await request(app)
      .patch(`/api/endpoints/${endpointId}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ name: "Public API v2" });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.body.endpoint.name).toBe("Public API v2");
  });

  test("Monitoring -> 3 failures create incident -> recovery resolves -> analytics & history", async () => {
    executeHttpCheck.mockResolvedValue({
      statusCode: 500,
      responseTime: 180,
      outcome: "FAILURE",
      errorMessage: "Unexpected HTTP status: 500",
    });

    // 3 consecutive failures
    await request(app)
      .post(`/api/monitor/${endpointId}/check`)
      .set("Authorization", `Bearer ${tokenA}`);
    await request(app)
      .post(`/api/monitor/${endpointId}/check`)
      .set("Authorization", `Bearer ${tokenA}`);
    const third = await request(app)
      .post(`/api/monitor/${endpointId}/check`)
      .set("Authorization", `Bearer ${tokenA}`);

    expect(third.statusCode).toBe(200);
    expect(third.body.result.health).toBe("DOWN");
    expect(third.body.result.incident.action).toBe("CREATED");

    // Verify OPEN incident
    const openInc = await request(app)
      .get("/api/incidents?status=OPEN")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(openInc.statusCode).toBe(200);
    expect(openInc.body.count).toBe(1);
    const incId = openInc.body.incidents[0]._id;

    // Incident details
    const detailRes = await request(app)
      .get(`/api/incidents/${incId}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(detailRes.statusCode).toBe(200);
    expect(detailRes.body.incident.status).toBe("OPEN");

    // Recovery check
    executeHttpCheck.mockResolvedValue({
      statusCode: 200,
      responseTime: 120,
      outcome: "SUCCESS",
      errorMessage: null,
    });

    const recovery = await request(app)
      .post(`/api/monitor/${endpointId}/check`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(recovery.statusCode).toBe(200);
    expect(recovery.body.result.health).toBe("UP");
    expect(recovery.body.result.incident.action).toBe("RESOLVED");

    // History API
    const historyRes = await request(app)
      .get(`/api/endpoints/${endpointId}/history?page=1&limit=10`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(historyRes.statusCode).toBe(200);
    expect(historyRes.body.pagination.total).toBe(4);
    expect(historyRes.body.history).toHaveLength(4);

    // Analytics API (1 success / 4 total = 25% uptime)
    const analyticsRes = await request(app)
      .get("/api/analytics/overview?range=24h")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(analyticsRes.statusCode).toBe(200);
    expect(analyticsRes.body.health.totalEndpoints).toBe(1);
    expect(analyticsRes.body.health.healthy).toBe(1);
    expect(analyticsRes.body.monitoring.totalChecks).toBe(4);
    expect(analyticsRes.body.monitoring.successfulChecks).toBe(1);
    expect(analyticsRes.body.monitoring.failedChecks).toBe(3);
    expect(analyticsRes.body.monitoring.uptime).toBe(25);
    expect(analyticsRes.body.openIncidents).toBe(0);
  });

  test("API Playground: SSRF blocked and safe proxy execution works", async () => {
    const blocked = await request(app)
      .post("/api/playground/execute")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ method: "GET", url: "http://127.0.0.1:5000/api/health" });
    expect(blocked.statusCode).toBe(400);

    const badHeader = await request(app)
      .post("/api/playground/execute")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        method: "GET",
        url: "https://api.example.com/data",
        headers: { Host: "evil.internal" },
      });
    expect(badHeader.statusCode).toBe(400);

    executeSafeHttpRequest.mockResolvedValueOnce({
      responseTime: 95,
      response: {
        status: 200,
        statusText: "OK",
        headers: { "content-type": "application/json" },
        data: Buffer.from(JSON.stringify({ ok: true })),
      },
    });

    const okRes = await request(app)
      .post("/api/playground/execute")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ method: "GET", url: "https://api.example.com/data" });
    expect(okRes.statusCode).toBe(200);
    expect(okRes.body.result.statusCode).toBe(200);
    expect(okRes.body.result.body).toEqual({ ok: true });
  });

  test("Deleting endpoint removes endpoint cleanly", async () => {
    const delRes = await request(app)
      .delete(`/api/endpoints/${endpointId}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(delRes.statusCode).toBe(200);

    const listRes = await request(app)
      .get("/api/endpoints")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(listRes.body.count).toBe(0);
  });
});
