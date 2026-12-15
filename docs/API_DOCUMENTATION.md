# API Sentinel — API Documentation

**Base URL (Local):** `http://localhost:5000/api`  
**Authentication:** Protected endpoints require `Authorization: Bearer <jwt_token>`.

---

## Health Check

### `GET /api/health`
Public endpoint to verify server availability.

**Response (`200 OK`):**
```json
{
  "success": true,
  "message": "API Sentinel backend is running!",
  "timestamp": "2026-12-12T17:00:00.000Z"
}
```

---

## Authentication

### `POST /api/auth/register`
Register a new user account.

**Request Body:**
```json
{
  "name": "Alice Security",
  "email": "alice@example.com",
  "password": "StrongPassword123!"
}
```

**Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Registration successful",
  "token": "<jwt>",
  "user": {
    "id": "675b...",
    "name": "Alice Security",
    "email": "alice@example.com",
    "role": "user",
    "createdAt": "2026-12-12T17:00:00.000Z"
  }
}
```

### `POST /api/auth/login`
Authenticate an existing user.

**Request Body:**
```json
{
  "email": "alice@example.com",
  "password": "StrongPassword123!"
}
```

**Response (`200 OK`):** Returns `{ success: true, message, token, user }`. Invalid credentials return `401 Unauthorized`.

### `GET /api/auth/me` *(Protected)*
Fetch the currently authenticated user profile.

**Response (`200 OK`):**
```json
{
  "success": true,
  "user": {
    "id": "675b...",
    "name": "Alice Security",
    "email": "alice@example.com",
    "role": "user",
    "createdAt": "2026-12-12T17:00:00.000Z"
  }
}
```

---

## Endpoints

### `GET /api/endpoints` *(Protected)*
List all endpoints owned by the authenticated user.

### `POST /api/endpoints` *(Protected)*
Register a new monitored endpoint (validated with Zod + SSRF checks).

**Request Body:**
```json
{
  "name": "Production Health",
  "url": "https://api.example.com/health",
  "method": "GET",
  "interval": 60,
  "timeout": 10000,
  "expectedStatusCodes": [200],
  "enabled": true
}
```

**Response (`201 Created`):** `{ success: true, message, endpoint }`.

### `GET /api/endpoints/:id` *(Protected)*
Retrieve a single owned endpoint. Returns `400` for invalid ObjectId, `404` if not found or owned by another user.

### `PATCH /api/endpoints/:id` *(Protected)*
Update one or more fields (`name`, `url`, `method`, `interval`, `timeout`, `expectedStatusCodes`, `enabled`).

### `DELETE /api/endpoints/:id` *(Protected)*
Delete an owned endpoint along with its associated check history and incidents.

### `GET /api/endpoints/:id/history?page=1&limit=20` *(Protected)*
Retrieve paginated check history for an owned endpoint (`limit` capped at `100`).

**Response (`200 OK`):**
```json
{
  "success": true,
  "endpoint": { "id": "675b...", "name": "Production Health", "url": "...", "health": "UP" },
  "pagination": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 },
  "history": [
    {
      "_id": "675c...",
      "endpointId": "675b...",
      "statusCode": 200,
      "responseTime": 132,
      "outcome": "SUCCESS",
      "errorMessage": null,
      "checkedAt": "2026-12-12T17:05:00.000Z"
    }
  ]
}
```

---

## Monitoring

### `POST /api/monitor/:id/check` *(Protected)*
Trigger an immediate manual check for an enabled endpoint owned by the user.

**Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Endpoint check completed",
  "result": {
    "endpointId": "675b...",
    "name": "Production Health",
    "health": "UP",
    "consecutiveFailures": 0,
    "statusCode": 200,
    "responseTime": 118,
    "outcome": "SUCCESS",
    "errorMessage": null,
    "checkedAt": "2026-12-12T17:06:00.000Z",
    "incident": { "action": "NONE", "incident": null }
  }
}
```

---

## Incidents

### `GET /api/incidents` *(Protected)*
List incidents for the authenticated user's endpoints.  
Optional query parameters: `status=OPEN|RESOLVED`, `endpointId=<id>`.

### `GET /api/incidents/:id` *(Protected)*
Fetch detailed information for a single incident owned by the user.

---

## Analytics

### `GET /api/analytics/overview?range=24h` *(Protected)*
Supported ranges: `24h`, `7d`, `30d`.  
Uptime is computed from recorded samples (`successfulChecks / totalChecks * 100`).

**Response (`200 OK`):**
```json
{
  "success": true,
  "range": "24h",
  "health": { "totalEndpoints": 4, "healthy": 3, "down": 1, "degraded": 0, "unknown": 0 },
  "monitoring": {
    "totalChecks": 120,
    "successfulChecks": 114,
    "failedChecks": 5,
    "timeoutChecks": 1,
    "averageResponseTime": 182,
    "uptime": 95
  },
  "trend": [
    {
      "bucket": "2026-12-12T16:00",
      "totalChecks": 10,
      "successfulChecks": 10,
      "failedChecks": 0,
      "timeoutChecks": 0,
      "avgResponseTime": 145
    }
  ],
  "openIncidents": 1
}
```

### `GET /api/analytics/:id?range=24h` *(Protected)*
Retrieve analytics summary and time-series `trend` for a single owned endpoint.

---

## API Playground

### `POST /api/playground/execute` *(Protected, rate-limited)*
Execute an outbound HTTP request through the backend SSRF-protected client.

**Request Body:**
```json
{
  "method": "POST",
  "url": "https://httpbin.org/post",
  "headers": { "Accept": "application/json" },
  "body": { "ping": "api-sentinel" },
  "timeout": 10000
}
```

**Response (`200 OK`):**
```json
{
  "success": true,
  "result": {
    "ok": true,
    "statusCode": 200,
    "statusText": "OK",
    "responseTime": 240,
    "sizeBytes": 412,
    "truncated": false,
    "contentType": "application/json",
    "headers": {},
    "body": {}
  }
}
```
Requests targeting local, private, metadata, or non-HTTP(S) URLs, or containing restricted headers (`Host`, `Connection`, `Content-Length`, etc.), return `400 Bad Request`.
