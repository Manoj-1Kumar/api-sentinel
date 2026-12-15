import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  RefreshCw,
  Server,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { analyticsService } from "../services/analyticsService";
import { endpointService } from "../services/endpointService";
import { incidentService } from "../services/incidentService";
import { useSocketEvent } from "../hooks/useSocketEvent";
import {
  EmptyState,
  ErrorBanner,
  LoadingSpinner,
  StatCard,
} from "../components/StateViews";
import {
  HealthBadge,
  IncidentStatusBadge,
  MethodBadge,
  SeverityBadge,
} from "../components/StatusBadge";
import {
  formatRelativeTime,
  formatResponseTime,
  getErrorMessage,
} from "../utils/formatters";

const RANGE_OPTIONS = [
  { value: "24h", label: "Last 24h" },
  { value: "7d", label: "Last 7d" },
  { value: "30d", label: "Last 30d" },
];

const HEALTH_CHART_COLORS = {
  Healthy: "#10b981",
  Degraded: "#f59e0b",
  Down: "#f43f5e",
  Unknown: "#64748b",
};

export default function DashboardPage() {
  const [range, setRange] = useState("24h");
  const [overview, setOverview] = useState(null);
  const [endpoints, setEndpoints] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const fetchDashboardData = useCallback(
    async (silent = false) => {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError("");

      try {
        const [overviewData, endpointsData, incidentsData] = await Promise.all([
          analyticsService.getOverview(range),
          endpointService.getAll(),
          incidentService.getAll(),
        ]);
        setOverview(overviewData);
        setEndpoints(endpointsData.endpoints || []);
        setIncidents(incidentsData.incidents || []);
      } catch (err) {
        setError(getErrorMessage(err, "Failed to load dashboard data."));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [range]
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [overviewData, endpointsData, incidentsData] = await Promise.all([
          analyticsService.getOverview(range),
          endpointService.getAll(),
          incidentService.getAll(),
        ]);
        if (!active) return;
        setOverview(overviewData);
        setEndpoints(endpointsData.endpoints || []);
        setIncidents(incidentsData.incidents || []);
        setError("");
      } catch (err) {
        if (!active) return;
        setError(getErrorMessage(err, "Failed to load dashboard data."));
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [range]);

  const handleEndpointUpdated = useCallback(
    (updated) => {
      setEndpoints((prev) =>
        prev.map((ep) => (ep._id === updated._id ? { ...ep, ...updated } : ep))
      );
      analyticsService
        .getOverview(range)
        .then(setOverview)
        .catch(() => {});
    },
    [range]
  );

  const handleIncidentCreated = useCallback(
    (incident) => {
      setIncidents((prev) => [
        incident,
        ...prev.filter((item) => item._id !== incident._id),
      ]);
      analyticsService
        .getOverview(range)
        .then(setOverview)
        .catch(() => {});
    },
    [range]
  );

  const handleIncidentResolved = useCallback(
    (incident) => {
      setIncidents((prev) =>
        prev.map((item) => (item._id === incident._id ? incident : item))
      );
      analyticsService
        .getOverview(range)
        .then(setOverview)
        .catch(() => {});
    },
    [range]
  );

  useSocketEvent("endpoint:updated", handleEndpointUpdated);
  useSocketEvent("incident:created", handleIncidentCreated);
  useSocketEvent("incident:resolved", handleIncidentResolved);

  const healthDistributionData = useMemo(() => {
    const health = overview?.health;
    if (!health) return [];
    return [
      { name: "Healthy", value: health.healthy || 0 },
      { name: "Degraded", value: health.degraded || 0 },
      { name: "Down", value: health.down || 0 },
      { name: "Unknown", value: health.unknown || 0 },
    ].filter((item) => item.value > 0);
  }, [overview]);

  const recentActivity = useMemo(() => {
    return [...endpoints]
      .filter((ep) => ep.lastCheckedAt)
      .sort((a, b) => new Date(b.lastCheckedAt) - new Date(a.lastCheckedAt))
      .slice(0, 6);
  }, [endpoints]);

  const recentIncidents = useMemo(() => incidents.slice(0, 5), [incidents]);
  const trendData = overview?.trend || [];

  if (loading) {
    return <LoadingSpinner label="Loading monitoring dashboard..." />;
  }

  const health = overview?.health || {
    totalEndpoints: 0,
    healthy: 0,
    down: 0,
    degraded: 0,
    unknown: 0,
  };
  const monitoring = overview?.monitoring || {
    totalChecks: 0,
    successfulChecks: 0,
    failedChecks: 0,
    timeoutChecks: 0,
    averageResponseTime: null,
    uptime: null,
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-100">
            Monitoring Overview
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Real-time service health, latency trends, and incident tracking.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-1">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setRange(opt.value)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  range === opt.value
                    ? "bg-blue-600 text-white"
                    : "text-slate-400 hover:text-slate-100"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => fetchDashboardData(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-xs font-medium text-slate-200 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={() => fetchDashboardData(false)} />

      {/* 7 Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Endpoints"
          value={health.totalEndpoints}
          subtitle={`${health.unknown} pending initial check`}
          icon={Server}
          accent="blue"
        />
        <StatCard
          title="Healthy Endpoints"
          value={health.healthy}
          subtitle="Responding within threshold"
          icon={CheckCircle2}
          accent="emerald"
        />
        <StatCard
          title="Down Endpoints"
          value={health.down}
          subtitle="3+ consecutive failures"
          icon={AlertOctagon}
          accent="rose"
        />
        <StatCard
          title="Degraded Endpoints"
          value={health.degraded}
          subtitle="Slow latency or partial failures"
          icon={AlertTriangle}
          accent="amber"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          title="Avg Response Time"
          value={formatResponseTime(monitoring.averageResponseTime)}
          subtitle={`Across ${monitoring.totalChecks} recorded checks`}
          icon={Clock}
          accent="violet"
        />
        <StatCard
          title="Sampled Uptime"
          value={monitoring.uptime !== null ? `${monitoring.uptime}%` : "—"}
          subtitle="Successful / total recorded checks"
          icon={TrendingUp}
          accent="emerald"
        />
        <StatCard
          title="Open Incidents"
          value={overview?.openIncidents ?? 0}
          subtitle="Active outage alerts"
          icon={ShieldAlert}
          accent="rose"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Response-time Trend */}
        <div className="lg:col-span-2 rounded-xl border border-slate-800 bg-slate-900/80 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Response-Time Trend
              </h2>
              <p className="text-xs text-slate-400">
                Average latency (ms) across recorded monitoring intervals
              </p>
            </div>
          </div>

          {trendData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-slate-500">
              No check samples recorded in this time range yet.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData}>
                  <defs>
                    <linearGradient id="latencyGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis
                    dataKey="bucket"
                    stroke="#64748b"
                    fontSize={11}
                    tickFormatter={(val) =>
                      val.includes("T") ? val.slice(11) : val.slice(5)
                    }
                  />
                  <YAxis stroke="#64748b" fontSize={11} unit="ms" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      borderColor: "#334155",
                      borderRadius: "8px",
                      fontSize: "12px",
                      color: "#f1f5f9",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="avgResponseTime"
                    name="Avg Latency (ms)"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    fill="url(#latencyGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Endpoint Health Distribution */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-5">
          <h2 className="text-sm font-semibold text-slate-100">
            Endpoint Health Distribution
          </h2>
          <p className="text-xs text-slate-400 mb-4">
            Current status across monitored endpoints
          </p>

          {healthDistributionData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-slate-500">
              Add endpoints to view health distribution.
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center">
              <ResponsiveContainer width="100%" height="80%">
                <PieChart>
                  <Pie
                    data={healthDistributionData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={76}
                    paddingAngle={3}
                  >
                    {healthDistributionData.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={HEALTH_CHART_COLORS[entry.name] || "#64748b"}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      borderColor: "#334155",
                      borderRadius: "8px",
                      fontSize: "12px",
                      color: "#f1f5f9",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex flex-wrap justify-center gap-3 text-xs">
                {healthDistributionData.map((entry) => (
                  <div key={entry.name} className="flex items-center gap-1.5 text-slate-300">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{
                        backgroundColor: HEALTH_CHART_COLORS[entry.name],
                      }}
                    />
                    <span>
                      {entry.name}: {entry.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Successful vs Failed Checks */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Successful vs Failed Checks
            </h2>
            <p className="text-xs text-slate-400">
              {monitoring.successfulChecks} successful · {monitoring.failedChecks} failed ·{" "}
              {monitoring.timeoutChecks} timeouts
            </p>
          </div>
        </div>

        {trendData.length === 0 ? (
          <div className="h-56 flex items-center justify-center text-sm text-slate-500">
            No check outcome history available for this period.
          </div>
        ) : (
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="bucket"
                  stroke="#64748b"
                  fontSize={11}
                  tickFormatter={(val) =>
                    val.includes("T") ? val.slice(11) : val.slice(5)
                  }
                />
                <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                    borderRadius: "8px",
                    fontSize: "12px",
                    color: "#f1f5f9",
                  }}
                />
                <Bar
                  dataKey="successfulChecks"
                  name="Successful"
                  fill="#10b981"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="failedChecks"
                  name="Failed / Timeout"
                  fill="#f43f5e"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Bottom Grid: Recent Incidents & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-100">
              Recent Incidents
            </h2>
            <Link
              to="/incidents"
              className="text-xs text-blue-400 hover:text-blue-300 inline-flex items-center gap-1"
            >
              View all <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {recentIncidents.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="No incidents recorded"
              description="Incidents open automatically after 3 consecutive failed checks."
            />
          ) : (
            <div className="space-y-3">
              {recentIncidents.map((inc) => (
                <div
                  key={inc._id}
                  className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-100 truncate">
                      {inc.title}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5 truncate">
                      {inc.endpointId?.name || "Endpoint"} · Started{" "}
                      {formatRelativeTime(inc.startedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <SeverityBadge severity={inc.severity} />
                    <IncidentStatusBadge status={inc.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-100">
              Recent Endpoint Activity
            </h2>
            <Link
              to="/endpoints"
              className="text-xs text-blue-400 hover:text-blue-300 inline-flex items-center gap-1"
            >
              Manage endpoints <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {recentActivity.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="No check activity yet"
              description="Add an endpoint or trigger a manual check to see live metrics."
            />
          ) : (
            <div className="space-y-3">
              {recentActivity.map((ep) => (
                <Link
                  key={ep._id}
                  to={`/endpoints/${ep._id}`}
                  className="rounded-lg border border-slate-800 bg-slate-950/70 hover:border-slate-700 p-3 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    <MethodBadge method={ep.method} />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-100 truncate">
                        {ep.name}
                      </p>
                      <p className="text-xs text-slate-400 truncate">
                        Checked {formatRelativeTime(ep.lastCheckedAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-mono text-slate-300">
                      {formatResponseTime(ep.lastResponseTime)}
                    </span>
                    <HealthBadge health={ep.health} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Endpoint Status Overview */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-100">
            Endpoint Status Overview
          </h2>
          <Link
            to="/endpoints"
            className="text-xs text-blue-400 hover:text-blue-300"
          >
            See all ({endpoints.length})
          </Link>
        </div>

        {endpoints.length === 0 ? (
          <EmptyState
            icon={Server}
            title="No endpoints configured"
            description="Create your first API monitor to begin tracking uptime and latency."
            action={
              <Link
                to="/endpoints"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-medium text-white"
              >
                Add Endpoint
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {endpoints.slice(0, 6).map((ep) => (
              <Link
                key={ep._id}
                to={`/endpoints/${ep._id}`}
                className="rounded-lg border border-slate-800 bg-slate-950/60 hover:border-slate-700 p-3.5 transition-colors flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-100 truncate">
                    {ep.name}
                  </span>
                  <HealthBadge health={ep.health} />
                </div>
                <p className="text-xs text-slate-400 font-mono truncate">
                  {ep.method} {ep.url}
                </p>
                <div className="flex items-center justify-between text-xs text-slate-400 pt-1 border-t border-slate-800/80">
                  <span>Latency: {formatResponseTime(ep.lastResponseTime)}</span>
                  <span>{ep.enabled ? `Every ${ep.interval}s` : "Paused"}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
