# API Sentinel

**Monitor. Detect. Understand. Improve.**

---

## 1. Project Overview

API Sentinel is a full-stack MERN API monitoring, incident detection, and testing platform. It allows developers and security-conscious teams to register public HTTP/HTTPS endpoints, run scheduled and manual availability checks, track response-time trends, detect outages automatically after consecutive failures, receive real-time updates over authenticated Socket.IO rooms, and test external APIs safely through an SSRF-protected server-side playground.

## 2. Problem Statement

Modern web and mobile applications depend heavily on internal microservices and third-party APIs. When an upstream endpoint degrades, times out, or returns unexpected HTTP status codes, teams often discover the issue only after end users report broken functionality. Ad-hoc browser API testers also lack centralized historical telemetry, automated outage detection, and server-side network protections.

## 3. Proposed Solution

API Sentinel centralizes API observability in one dark-mode developer workspace:

- **Scheduled & On-Demand Probing:** Periodically checks enabled endpoints according to their configured intervals without overlapping checks.
- **Automated Incident Lifecycle:** Opens an `OUTAGE` incident after **3 consecutive failed checks** and resolves it automatically when a recovery check succeeds.
- **Sampling-Based Analytics:** Aggregates recorded MongoDB check samples into latency trends, response-time averages, and sampled uptime (`successful recorded checks / total recorded checks`).
- **Real-Time Telemetry:** Pushes `endpoint:updated`, `incident:created`, and `incident:resolved` events over JWT-authenticated, user-scoped Socket.IO rooms.
- **SSRF-Protected Execution:** Validates URLs, resolves DNS, blocks private/loopback/metadata IP ranges, pins resolved IPs, disables automatic redirects, and enforces payload/time caps for both monitoring and the API Playground.

## 4. Features

- **Authentication & Isolation:** User registration, login, `bcryptjs` password hashing, JWT bearer protection, and strict per-user ownership checks.
- **Endpoint Management:** Create, edit, pause/resume, search, filter, and delete monitored endpoints with custom intervals, timeouts, HTTP methods, and expected status codes.
- **Monitoring Engine & History:** Persists every probe (`statusCode`, `responseTime`, `outcome`, `errorMessage`, `checkedAt`) with paginated history and response-time charts.
- **Incident Management:** Filterable `OPEN` and `RESOLVED` incident feed with severity, duration, and detailed inspection modal.
- **Analytics Overview:** Time-range filtering (`24h`, `7d`, `30d`), health distribution, latency trend chart, and check outcome breakdown.
- **SSRF-Safe API Testing Playground:** Execute `GET`, `POST`, `PUT`, `PATCH`, and `DELETE` requests with custom headers and JSON bodies through the backend proxy.

## 5. Technology Stack

- **Frontend:** React, Vite, JavaScript, React Router DOM, Tailwind CSS, Axios, Lucide React, Recharts, Socket.IO Client
- **Backend:** Node.js, Express.js, MongoDB Atlas, Mongoose, JWT (`jsonwebtoken`), `bcryptjs`, Zod, Axios, Socket.IO, `node-cron`, Helmet, `express-rate-limit`, `ipaddr.js`
- **Testing:** Jest, Supertest, Vitest, React Testing Library
- **Target Hosting:** Render (backend), Vercel (frontend), MongoDB Atlas (database)

## 6. Architecture Overview

1. **Client (React + Vite):** Authenticates with JWT, attaches Bearer headers via Axios interceptors, renders Recharts visualizations, and connects to Socket.IO with `{ auth: { token } }`.
2. **API & Socket Server (Express + HTTP + Socket.IO):** Validates inputs with Zod, enforces ownership per user, serves REST endpoints under `/api/*`, and binds Socket.IO users to private `user:<userId>` rooms.
3. **Monitoring Scheduler & Services:** A `node-cron` scheduler runs every 15 seconds, selects due enabled endpoints with bounded concurrency (`5`) and an in-flight overlap lock, executes SSRF-safe HTTP checks, records `CheckResult`, updates `Endpoint` health, runs `detectIncident`, and emits Socket.IO events after database persistence succeeds.

### Technical Documentation

- [System Architecture](docs/architecture.md) — Frontend, backend, models, monitoring workflow, Socket.IO, and SSRF defense layers
- [API Documentation](docs/API_DOCUMENTATION.md) — REST endpoints, payloads, and example responses
- [Code0 Extension Usage Log](docs/CODE0_USAGE.md) — Security and architecture review activities completed with Code0

## 7. Folder Structure

```text
api-sentinel/
├── client/
│   └── src/
│       ├── components/
│       ├── context/
│       ├── hooks/
│       ├── layouts/
│       ├── pages/
│       ├── services/
│       ├── tests/
│       └── utils/
├── server/
│   ├── config/
│   ├── controllers/
│   ├── jobs/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── services/
│   │   ├── incidents/
│   │   └── monitoring/
│   ├── tests/
│   ├── validators/
│   ├── app.js
│   └── server.js
├── docs/
│   ├── API_DOCUMENTATION.md
│   ├── CODE0_USAGE.md
│   └── architecture.md
├── screenshots/
├── .gitignore
└── README.md
```

## 8. Installation Instructions

```bash
# Clone the repository
git clone <your-repository-url>
cd api-sentinel

# Install backend dependencies
cd server
npm install

# Install frontend dependencies
cd ../client
npm install
```

## 9. Environment Variables

### Backend (`server/.env`)

Copy `server/.env.example` to `server/.env` and provide real values:

| Variable | Description | Example |
| --- | --- | --- |
| `PORT` | HTTP server port | `5000` |
| `NODE_ENV` | Runtime environment (`development` / `production`) | `development` |
| `MONGO_URI` | MongoDB Atlas connection string | `mongodb+srv://...` |
| `JWT_SECRET` | Secret key used to sign/verify JWTs | `long-random-secret` |
| `CLIENT_URL` | Allowed frontend origin(s) for CORS & Socket.IO | `http://localhost:5173` |

### Frontend (`client/.env`)

Copy `client/.env.example` to `client/.env`:

| Variable | Description | Example |
| --- | --- | --- |
| `VITE_API_URL` | Backend base URL (without `/api`) | `http://localhost:5000` |

## 10. How to Run Locally

Start the backend server in one terminal:

```bash
cd server
npm run dev
```

Start the frontend Vite dev server in a second terminal:

```bash
cd client
npm run dev
```

- Frontend URL: `http://localhost:5173`
- Backend Health Check: `http://localhost:5000/api/health`

## 11. API Endpoint Documentation

Core routes (all protected routes require `Authorization: Bearer <token>`):

- `GET /api/health` — Backend health check
- `POST /api/auth/register` — Register a new user
- `POST /api/auth/login` — Authenticate and receive JWT
- `GET /api/auth/me` — Fetch current authenticated user
- `GET /api/endpoints` · `POST /api/endpoints` — List or create endpoints
- `GET /api/endpoints/:id` · `PATCH /api/endpoints/:id` · `DELETE /api/endpoints/:id` — Manage single endpoint
- `GET /api/endpoints/:id/history` — Paginated check history
- `POST /api/monitor/:id/check` — Trigger manual check
- `GET /api/incidents` · `GET /api/incidents/:id` — List/filter incidents and inspect details
- `GET /api/analytics/overview` · `GET /api/analytics/:id` — Sampling-based metrics and trends
- `POST /api/playground/execute` — SSRF-safe server-side API testing proxy

Full request/response documentation is available in [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md).

## 12. Testing Instructions

```bash
# Backend unit & integration tests (Jest + Supertest)
cd server
npm test

# Frontend lint, tests (Vitest + React Testing Library), and production build
cd ../client
npm run lint
npm test
npm run build
```

## 13. Deployment Instructions

### MongoDB Atlas
1. Create a cluster in MongoDB Atlas and configure a database user with read/write permissions.
2. Allow network access for your backend host and copy the connection string into `MONGO_URI`.

### Render (Backend)
1. Create a **Web Service** with root directory `server`.
2. Build Command: `npm install` · Start Command: `npm start` (`node server.js`).
3. Set `NODE_ENV=production`, `MONGO_URI`, `JWT_SECRET`, and `CLIENT_URL` (your Vercel origin).
4. Set Health Check Path to `/api/health`.

> **Free-Tier Caveat:** Free Render services spin down during inactivity, pausing the in-process `node-cron` monitoring scheduler while asleep. Free-tier hosting does not guarantee continuous 24/7 monitoring.

### Vercel (Frontend)
1. Import the repository with Root Directory `client` and Vite preset (`npm run build`, output `dist`).
2. Set `VITE_API_URL` to your deployed backend URL.
3. `client/vercel.json` is configured for SPA client-side route rewrites to `/index.html`.

## 14. Security Considerations

- **SSRF Defense-in-Depth:** Validates `http:` / `https:` schemes only, rejects embedded credentials, strips trailing DNS dots, blocks `localhost`, `.local`, `.internal`, `.arpa`, resolves DNS records (`all: true`), validates every returned IPv4/IPv6 address with `ipaddr.js` (allowing only `"unicast"`), pins the socket lookup to the validated IP to resist DNS rebinding, disables redirects (`maxRedirects: 0`), disables proxy overrides (`proxy: false`), and enforces request/response byte limits and hard timeouts (`AbortSignal.timeout`).
- **Authentication & Authorization:** Passwords hashed with `bcryptjs` (cost 12); JWTs verified on HTTP routes and Socket.IO handshakes without logging tokens; every endpoint, history, incident, and analytics query enforces ownership via `userId`.
- **API Hardening:** `helmet` security headers, CORS origin restriction, `1mb` JSON payload limit, and `express-rate-limit` throttling.

## 15. Screenshots

- **Registration:** ![Registration](screenshots/01-Register.png)
- **Sign In:** ![Sign In](screenshots/02-SignIn.png)
- **API Playground:** ![API Playground](screenshots/03-API-Playground.png)
- **Endpoint Manager:** ![Endpoint Manager](screenshots/04-Endpoint%20Manager.png)
- **Incidents:** ![Incidents](screenshots/05-Incidents.png)
- **Dashboard (Overview & Charts):** ![Dashboard Overview](screenshots/06-Dashboard.png)
- **Dashboard (Activity & Status):** ![Dashboard Activity](screenshots/07-Dashboard.png)
- **Mobile Responsive Views:**
  - ![Mobile View 1](screenshots/08-Mobile%20UI.png)
  - ![Mobile View 2](screenshots/09-Mobile%20UI.png)

## 16. Future Improvements

- Alert notifications via webhooks, Slack, or email when incidents open/resolve.
- Dedicated background worker queue (external cron/worker) for guaranteed uptime monitoring independent of web-server sleep cycles.
- Multi-region probe execution and configurable latency threshold alerts (`HIGH_LATENCY`).
- Exportable CSV/JSON uptime reports.
