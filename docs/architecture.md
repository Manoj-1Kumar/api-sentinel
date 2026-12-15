# API Sentinel — System Architecture

## 1. Frontend Architecture

The React frontend (`client/`) is built with Vite, React Router DOM v7, Tailwind CSS, Recharts, Lucide React, and Socket.IO Client.

- **Auth State & Session Management (`src/context/AuthContext.jsx`, `src/hooks/useAuth.js`):**
  - Stores JWT in `localStorage` (`api_sentinel_token`), validates active sessions on load via `GET /api/auth/me`, and handles global `401` interceptor callbacks.
  - Manages the Socket.IO lifecycle: connects when a valid token is present, reconnects when auth is restored, and disconnects immediately on logout.
- **API Service Layer (`src/services/`):**
  - Centralizes Axios configuration (`api.js`) and domain modules (`authService.js`, `endpointService.js`, `monitoringService.js`, `incidentService.js`, `analyticsService.js`, `playgroundService.js`, `socket.js`).
- **Layouts & Routing (`src/layouts/DashboardLayout.jsx`, `src/components/ProtectedRoute.jsx`):**
  - Public routes: `/login`, `/register`.
  - Protected routes: `/dashboard`, `/endpoints`, `/endpoints/:id`, `/incidents`, `/playground`, `/settings`.

## 2. Backend Architecture

The Node.js/Express backend (`server/`) follows a layered structure:

- **`app.js` & `server.js`:** Configures Express middleware (`helmet`, `cors`, `express.json`, `express-rate-limit`), mounts `/api/*` routes, attaches Socket.IO to the shared `http.Server`, connects to MongoDB Atlas, and starts the monitoring job.
- **`validators/`:** Zod schemas (`authValidator.js`, `endpointValidator.js`, `playgroundValidator.js`) validate and sanitize inputs before database or network calls.
- **`middleware/authMiddleware.js`:** Extracts and verifies Bearer JWTs and sets `req.user = { id }`.
- **`controllers/`:** Handle HTTP validation, ownership authorization, and response formatting.
- **`services/`:** Encapsulate SSRF validation (`safeUrlService.js`), pinned HTTP execution (`httpRequestService.js`), monitoring orchestration (`monitoringService.js`), and incident state transitions (`incidentService.js`).

## 3. MongoDB Data Models

- **`User` (`models/User.js`):** `name`, `email` (unique), `passwordHash` (`select: false`), `role`, timestamps.
- **`Endpoint` (`models/Endpoint.js`):** `userId` (indexed ref to `User`), `name`, `url`, `method`, `interval` (30–3600s), `timeout` (1000–30000ms), `expectedStatusCodes`, `enabled`, `health` (`UNKNOWN` | `UP` | `DOWN` | `DEGRADED`), `consecutiveFailures`, `lastCheckedAt`, `lastResponseTime`.
- **`CheckResult` (`models/CheckResult.js`):** `endpointId` (indexed with `checkedAt`), `statusCode`, `responseTime`, `outcome` (`SUCCESS` | `FAILURE` | `TIMEOUT`), `errorMessage`, `checkedAt`.
- **`Incident` (`models/Incident.js`):** `endpointId`, `type` (`OUTAGE` | `HIGH_LATENCY`), `severity`, `status` (`OPEN` | `RESOLVED`), `title`, `description`, `startedAt`, `recoveredAt`.

## 4. Monitoring Workflow

1. **Scheduler (`jobs/monitoringJob.js`):**
   - `node-cron` runs every 15 seconds (`*/15 * * * * *`) guarded by `isTickRunning`.
   - Fetches enabled endpoints due for a check (`elapsedMs >= endpoint.interval * 1000`), skipping any endpoint already tracked in `inFlightChecks`.
   - Runs checks using a bounded concurrency pool (`CONCURRENCY_LIMIT = 5`).
2. **Probe Execution (`services/monitoring/monitoringService.js`):**
   - Prevents overlapping manual/scheduled checks on the same endpoint via an in-memory `inFlightChecks` map.
   - Calls `executeHttpCheck`, persists a `CheckResult`, calculates `consecutiveFailures`, and updates `Endpoint.health`:
     - Success with latency `<= 2000ms` -> `UP`
     - Success with latency `> 2000ms` -> `DEGRADED`
     - Failure with `< 3` consecutive failures -> `DEGRADED`
     - Failure with `>= 3` consecutive failures -> `DOWN`

## 5. Incident Detection Workflow

1. When a check fails and `endpoint.consecutiveFailures >= 3`, `detectIncident` checks for an existing `OPEN` `OUTAGE` incident on that endpoint.
2. If none exists, it creates a new `OPEN` incident (`action: "CREATED"`), avoiding duplicate alerts during prolonged outages.
3. When a subsequent check returns `SUCCESS`, `detectIncident` finds any `OPEN` `OUTAGE` incident for that endpoint, updates `status = "RESOLVED"` and `recoveredAt = new Date()`, and returns `action: "RESOLVED"`.

## 6. Socket.IO Communication

- **Handshake Authentication (`config/socket.js`):** Verifies `socket.handshake.auth?.token` with `JWT_SECRET` without logging tokens.
- **Private Rooms:** Each connected socket joins `user:${socket.userId}`.
- **Server-to-Client Events (emitted only after MongoDB writes succeed):**
  - `endpoint:updated` — Updated endpoint status and latest check summary.
  - `incident:created` — Newly opened outage incident.
  - `incident:resolved` — Recovered incident with `recoveredAt`.

## 7. Security Architecture

- **SSRF Protection (`safeUrlService.js` + `httpRequestService.js`):**
  - Enforces `http:` / `https:` protocols and rejects embedded credentials.
  - Normalizes hostnames (including trailing dots) and blocks `localhost`, `.local`, `.internal`, `.localdomain`, `.arpa`, and cloud metadata domains.
  - Resolves all A/AAAA DNS records and uses `ipaddr.js` to reject any address whose `range()` is not `"unicast"` (blocking loopback, RFC1918 private, link-local `169.254.0.0/16`, CGNAT `100.64.0.0/10`, IPv4-mapped IPv6, ULA `fc00::/7`, multicast, unspecified).
  - Pins the validated IP in Node `http.Agent` / `https.Agent` `lookup` to defend against DNS rebinding.
  - Disables automatic redirects (`maxRedirects: 0`), disables proxy env overrides (`proxy: false`), caps request/response payload sizes, and enforces `AbortSignal.timeout`.
- **API Playground Isolation:** Browser requests never contact external targets directly; they pass through `POST /api/playground/execute`, which applies the same SSRF pipeline plus restricted-header filtering and rate limiting.
