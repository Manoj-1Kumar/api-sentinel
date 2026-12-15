# Code0 VS Code Extension Usage Log

This document records actual activities performed with the **Code0** VS Code extension (`frigga.code0`) during the security review and evaluation of **API Sentinel**.

---

## Overview of Activities

| # | Activity | Target Scope | Evidence |
| --- | --- | --- | --- |
| 1 | SSRF Protection Security Audit | `safeUrlService.js`, `httpRequestService.js` | [code0-activity-1.png](../screenshots/code0-activity-1.png) |
| 2 | Monitoring Scheduler & Concurrency Review | `monitoringJob.js`, `monitoringService.js` | [code0-activity-2.png](../screenshots/code0-activity-2.png) |
| 3 | Socket.IO Auth & Room Isolation Trace | `socket.js`, `AuthContext.jsx`, `socket.js` (client) | [code0-activity-3.png](../screenshots/code0-activity-3.png) |
| 4 | API Playground Validation & Header Review | `playgroundValidator.js`, `playgroundController.js` | [code0-activity-4.png](../screenshots/code0-activity-4.png) |

---

## Activity 1: SSRF Protection Security Audit

- **Target Files:** `server/services/safeUrlService.js`, `server/services/monitoring/httpRequestService.js`

### Task Performed

Asked Code0 to review `safeUrlService.js` and `httpRequestService.js` for Server-Side Request Forgery (SSRF) bypasses, including IPv6-mapped IPv4 addresses, DNS rebinding, redirect handling, and proxy overrides.

### What Code0 Helped With

#### Existing Security Protections Identified
- Allows only `http:` and `https:` protocols and rejects embedded URL credentials.
- Blocks `localhost`, `.local`, `.internal`, `.localdomain`, `.arpa`, and private/reserved IP ranges.
- Resolves all DNS records (`all: true`) and rejects hostnames if any resolved IP is non-public.
- Uses a `pinnedLookup` agent function to bind sockets to the validated IP (DNS-rebinding defense).
- Disables automatic redirects (`maxRedirects: 0`) and disables proxy overrides (`proxy: false`).

#### Findings & Recommendations Reported by Code0

| Severity | Area | Finding / Recommendation |
| --- | --- | --- |
| High | IPv6-mapped IPv4 validation | Verify `isPublicIp()` rejects `::ffff:` mapped private/loopback IPv4 addresses and non-global IPv6 ranges rather than relying solely on inferred library behavior. |
| Medium | IPv6 range coverage | Ensure IPv6 loopback, link-local, unique-local, and special ranges fail closed. |
| Medium | DNS validation consistency | Keep `pinnedLookup` and hostname verification consistent across connect-time checks. |
| Low | Request headers & proxy handling | Filter unnecessary hop-by-hop headers and preserve `maxRedirects: 0` and `proxy: false`. |

### What I Independently Reviewed / Verified

- Executed `ipaddr.js` directly in Node.js against `::1`, `::ffff:127.0.0.1`, `::ffff:169.254.169.254`, `100.64.0.1`, `0.0.0.0`, `fc00::1`, `fe80::1`, `ff02::1`, `64:ff9b::127.0.0.1`, `2002:7f00:0001::`, and `2001:0000::` to confirm `ipaddr.process(...).range()` returns non-`"unicast"` values for all of them.
- Ran Jest SSRF unit tests in `server/tests/ssrf.test.js` (`npm test` in `server/`).

### Final Outcome

Verified all SSRF edge cases pass automated tests; confirmed `ipaddr.process()` normalizes IPv4-mapped IPv6 addresses and blocks private, loopback, link-local, CGNAT, and metadata ranges.

### Evidence

![Code0 Activity 1 — SSRF Review](../screenshots/code0-activity-1.png)

---

## Activity 2: Monitoring Scheduler & Concurrency Review

- **Target Files:** `server/jobs/monitoringJob.js`, `server/services/monitoring/monitoringService.js`

### Task Performed

Used Code0 to inspect `monitoringJob.js` and `monitoringService.js` for overlapping `node-cron` executions, race conditions on `consecutiveFailures`, and concurrency limits.

### What Code0 Helped With

#### 1. Overlapping Cron Executions
- **Single-process guards verified:**
  - `runScheduledMonitoringPass` is guarded by `isTickRunning` (set synchronously before the first `await` and cleared in `finally`), so overlapping 15-second ticks return immediately without interleaving.
  - `startMonitoringJob` is idempotent via the `scheduledTask` singleton.
- **Architectural limitations identified:**
  - `isTickRunning` and `inFlightChecks` are process-local variables; horizontal scaling with multiple backend instances against one MongoDB database would require a distributed lock or lease.
  - `stopMonitoringJob` stops future ticks without cancelling an active pass mid-flight.

#### 2. Race Conditions on `consecutiveFailures`
- **In-process safety:** `checkEndpoint` checks `inFlightChecks.has(key)` and sets the promise before any `await`, making the check-and-set atomic in Node's single-threaded event loop. Concurrent manual calls await the active promise, while scheduled passes pass `skipIfRunning: true` and skip.
- **Cross-process caveat:** `performEndpointCheck` uses a read-modify-write pattern (`findOne` -> compute `consecutiveFailures` -> `findByIdAndUpdate`), which is safe within one Node process due to `inFlightChecks` but not across multiple worker processes.

#### 3. Concurrency Control
- Verified `runWithConcurrency` caps scheduled execution to `CONCURRENCY_LIMIT = 5` workers per pass, while manual checks run immediately via `monitoringController.js`.

### What I Independently Reviewed / Verified

- Reviewed `isTickRunning`, `inFlightChecks`, `skipIfRunning`, and `CONCURRENCY_LIMIT = 5` in `server/jobs/monitoringJob.js` and `server/services/monitoring/monitoringService.js`.
- Verified incident threshold (`3` consecutive failures) and recovery resolution behavior in `server/tests/monitoring.test.js`.

### Final Outcome

Confirmed single-instance scheduler execution is protected against overlapping ticks, concurrent endpoint checks, and unbounded concurrency, and documented the single-process scope clearly.

### Evidence

![Code0 Activity 2 — Monitoring Concurrency Inspection](../screenshots/code0-activity-2.png)

---

## Activity 3: Socket.IO Authentication & Room Isolation Trace

- **Target Files:** `server/config/socket.js`, `client/src/context/AuthContext.jsx`, `client/src/services/socket.js`

### Task Performed

Asked Code0 to trace JWT authentication on Socket.IO handshakes, private room scoping (`user:<userId>`), and logout/reconnection cleanup across backend and frontend.

### What Code0 Helped With

#### 1. Handshake Authentication Flow
- Server issues 24-hour JWTs (`{ id: userId }`) on login/register (`server/controllers/authController.js`).
- Client stores the token in `localStorage` (`api_sentinel_token`), validates it via `GET /api/auth/me` on mount, and opens Socket.IO with `{ auth: { token } }` only after `/auth/me` succeeds.
- Server middleware (`server/config/socket.js`) rejects missing/non-string tokens, verifies signatures with `JWT_SECRET`, sets `socket.userId = String(decoded.id)`, and never logs token strings.

#### 2. Room Isolation & Push-Only Model
- On connection, each socket joins only `user:${socket.userId}` with no client-callable room-join or emit handlers.
- Events (`endpoint:updated`, `incident:created`, `incident:resolved`) are emitted server-side to the owner's room only after MongoDB writes succeed.

#### 3. Logout & Reconnection Behavior
- Logout clears `localStorage`, resets React auth state, removes socket listeners, disconnects the socket, and redirects to `/login`.
- HTTP `401` responses (outside login/register attempts) trigger automatic logout via Axios interceptors.
- Socket.IO client attempts up to 10 reconnections (`1500ms` delay) using `websocket` and `polling` transports.

#### 4. Future Improvement Opportunities Identified
- Add cross-tab logout synchronization (`storage` event listener).
- Trigger state resynchronization upon socket reconnection to catch events missed while offline.
- Validate user existence during socket handshake if immediate user-deletion revocation is required.

### What I Independently Reviewed / Verified

- Ran `server/tests/socket.test.js` (`npm test` in `server/`) verifying missing-token rejection, invalid-token rejection, valid JWT handshake acceptance, and `emitToUser` room targeting.
- Inspected `server/config/socket.js` to confirm no JWT tokens appear in logs.

### Final Outcome

Verified JWT-authenticated Socket.IO handshakes, private user room scoping, and clean logout disconnection are implemented and covered by unit tests.

### Evidence

![Code0 Activity 3 — JWT and Socket.IO Trace](../screenshots/code0-activity-3.png)

---

## Activity 4: API Playground Input Validation & Header Sanitization

- **Target Files:** `server/validators/playgroundValidator.js`, `server/controllers/playgroundController.js`, `server/services/monitoring/httpRequestService.js`

### Task Performed

Used Code0 to review `POST /api/playground/execute` for CRLF header injection, request/response size limits, and Zod validation edge cases.

### What Code0 Helped With

#### Security Controls Verified
- **Header values:** Zod rejects `\r` and `\n`, Axios sanitizes control characters, and Node HTTP rejects `ERR_INVALID_CHAR`.
- **Header names:** Zod rejects `[\r\n:]` and blocks `host`, `connection`, `content-length`, `transfer-encoding`, `upgrade`, `keep-alive`, `proxy-connection`, `proxy-authorization`, `te`, and `trailer` case-insensitively.
- **Methods & URLs:** Strict method enum (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`), URL length capped at `2048` characters, parsed via WHATWG `URL`.
- **Body & response caps:** Request body capped at `512 KB`, upstream response capped at `1 MB` (`200 KB` preview truncation), `maxRedirects: 0`, `proxy: false`, and `1s–15s` timeout enforcement.

#### Defense-in-Depth Recommendations Reported by Code0

| Severity | Finding | Recommended Hardening |
| --- | --- | --- |
| Low | Header name validation uses a blocklist | Replace or supplement blocklist with HTTP header-name token allowlist (`^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$`). |
| Low | Control characters in header values | Explicitly reject C0/DEL characters in Zod before Axios strips them. |
| Medium-Low | Server-level HTTP timeouts | Configure explicit Node `httpServer.headersTimeout` and `requestTimeout`. |
| Low | Double DNS validation | Validate once in controller/executor and pass the pinned target directly to avoid redundant DNS lookups. |

### What I Independently Reviewed / Verified

- Tested invalid URLs, SSRF targets (`127.0.0.1`), forbidden `Host` header rejection (`400`), and mocked proxy execution (`200`) in `server/tests/api.test.js`.

### Final Outcome

Confirmed no exploitable CRLF injection or size-limit bypasses exist in the playground proxy, with defense-in-depth improvements documented for future hardening.

### Evidence

![Code0 Activity 4 — API Playground Security Review](../screenshots/code0-activity-4.png)
