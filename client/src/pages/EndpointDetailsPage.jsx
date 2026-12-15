import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Loader2,
  TrendingUp,
  Zap,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { analyticsService } from "../services/analyticsService";
import { endpointService } from "../services/endpointService";
import { incidentService } from "../services/incidentService";
import { monitoringService } from "../services/monitoringService";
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
  OutcomeBadge,
  SeverityBadge,
} from "../components/StatusBadge";
import {
  formatDateTime,
  formatResponseTime,
  getErrorMessage,
} from "../utils/formatters";

export default function EndpointDetailsPage() {
  const { id } = useParams();
  const [range, setRange] = useState("24h");
  const [page, setPage] = useState(1);

  const [endpoint, setEndpoint] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [historyData, setHistoryData] = useState({ history: [], pagination: {} });
  const [incidents, setIncidents] = useState([]);

  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [checkBanner, setCheckBanner] = useState("");

  const fetchDetails = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [epRes, analyticsRes, historyRes, incRes] = await Promise.all([
        endpointService.getById(id),
        analyticsService.getEndpointAnalytics(id, range),
        endpointService.getHistory(id, { page, limit: 15 }),
        incidentService.getAll({ endpointId: id }),
      ]);
      setEndpoint(epRes.endpoint);
      setAnalytics(analyticsRes.analytics);
      setHistoryData({
        history: historyRes.history || [],
        pagination: historyRes.pagination || {},
      });
      setIncidents(incRes.incidents || []);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load endpoint details."));
    } finally {
      setLoading(false);
    }
  }, [id, range, page]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [epRes, analyticsRes, historyRes, incRes] = await Promise.all([
          endpointService.getById(id),
          analyticsService.getEndpointAnalytics(id, range),
          endpointService.getHistory(id, { page, limit: 15 }),
          incidentService.getAll({ endpointId: id }),
        ]);
        if (!active) return;
        setEndpoint(epRes.endpoint);
        setAnalytics(analyticsRes.analytics);
        setHistoryData({
          history: historyRes.history || [],
          pagination: historyRes.pagination || {},
        });
        setIncidents(incRes.incidents || []);
        setError("");
      } catch (err) {
        if (!active) return;
        setError(getErrorMessage(err, "Failed to load endpoint details."));
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [id, range, page]);

  const handleEndpointUpdated = useCallback(
    (updated) => {
      if (updated._id !== id) return;
      setEndpoint((prev) => (prev ? { ...prev, ...updated } : prev));
      if (updated.latestCheck && page === 1) {
        setHistoryData((prev) => ({
          ...prev,
          history: [
            updated.latestCheck,
            ...prev.history.filter((h) => h._id !== updated.latestCheck._id),
          ].slice(0, 15),
        }));
      }
    },
    [id, page]
  );

  const handleIncidentEvent = useCallback(
    (incident) => {
      const incEndpointId = incident.endpointId?._id || incident.endpointId;
      if (incEndpointId !== id) return;
      setIncidents((prev) => [
        incident,
        ...prev.filter((item) => item._id !== incident._id),
      ]);
    },
    [id]
  );

  useSocketEvent("endpoint:updated", handleEndpointUpdated);
  useSocketEvent("incident:created", handleIncidentEvent);
  useSocketEvent("incident:resolved", handleIncidentEvent);

  const handleManualCheck = async () => {
    if (!endpoint?.enabled) {
      setError("Monitoring is paused for this endpoint. Enable it first.");
      return;
    }
    setChecking(true);
    setError("");
    setCheckBanner("");
    try {
      const data = await monitoringService.runCheck(id);
      const res = data.result;
      setCheckBanner(
        `Check completed: ${res.outcome} (${res.statusCode ?? "N/A"}) in ${res.responseTime} ms`
      );
      await fetchDetails();
    } catch (err) {
      setError(getErrorMessage(err, "Failed to execute manual check."));
    } finally {
      setChecking(false);
    }
  };

  const chartData = useMemo(() => {
    return [...(historyData.history || [])]
      .reverse()
      .map((item) => ({
        time: new Date(item.checkedAt).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
        responseTime: item.responseTime ?? 0,
        outcome: item.outcome,
      }));
  }, [historyData.history]);

  if (loading) {
    return <LoadingSpinner label="Loading endpoint telemetry..." />;
  }

  if (!endpoint) {
    return (
      <div className="space-y-4">
        <Link
          to="/endpoints"
          className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-200"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Endpoints
        </Link>
        <ErrorBanner message={error || "Endpoint not found."} />
      </div>
    );
  }

  const pagination = historyData.pagination || { page: 1, totalPages: 1, total: 0 };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <Link
            to="/endpoints"
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Endpoints
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold text-slate-100">
              {endpoint.name}
            </h1>
            <HealthBadge health={endpoint.health} />
            <MethodBadge method={endpoint.method} />
          </div>
          <p className="text-xs text-slate-400 font-mono mt-1 break-all">
            {endpoint.url}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-1">
            {["24h", "7d", "30d"].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  range === r
                    ? "bg-blue-600 text-white"
                    : "text-slate-400 hover:text-slate-100"
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleManualCheck}
            disabled={checking || !endpoint.enabled}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm font-medium text-white cursor-pointer"
          >
            {checking ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Zap className="w-4 h-4" />
            )}
            {checking ? "Checking..." : "Check Now"}
          </button>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={fetchDetails} />

      {checkBanner && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-200">
          {checkBanner}
        </div>
      )}

      {/* Summary metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Last Response Time"
          value={formatResponseTime(endpoint.lastResponseTime)}
          subtitle={`Checked ${formatDateTime(endpoint.lastCheckedAt)}`}
          icon={Clock}
          accent="blue"
        />
        <StatCard
          title={`Sampled Uptime (${range})`}
          value={
            analytics?.uptime !== null && analytics?.uptime !== undefined
              ? `${analytics.uptime}%`
              : "—"
          }
          subtitle={`${analytics?.successfulChecks || 0} / ${analytics?.totalChecks || 0} checks`}
          icon={TrendingUp}
          accent="emerald"
        />
        <StatCard
          title={`Avg Latency (${range})`}
          value={formatResponseTime(analytics?.averageResponseTime)}
          subtitle={`Interval: ${endpoint.interval}s · Timeout: ${endpoint.timeout}ms`}
          icon={CheckCircle2}
          accent="violet"
        />
        <StatCard
          title="Expected Status"
          value={(endpoint.expectedStatusCodes || [200]).join(", ")}
          subtitle={`Monitoring: ${endpoint.enabled ? "Active" : "Paused"}`}
          accent="amber"
        />
      </div>

      {/* Response-time Chart */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-5">
        <h2 className="text-sm font-semibold text-slate-100 mb-1">
          Recent Response Time
        </h2>
        <p className="text-xs text-slate-400 mb-4">
          Latency across the latest {chartData.length} checks on this page
        </p>

        {chartData.length === 0 ? (
          <div className="h-56 flex items-center justify-center text-sm text-slate-500">
            No monitoring checks recorded yet.
          </div>
        ) : (
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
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
                <Line
                  type="monotone"
                  dataKey="responseTime"
                  name="Response Time (ms)"
                  stroke="#8b5cf6"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Recent Incidents */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-5">
        <h2 className="text-sm font-semibold text-slate-100 mb-4">
          Recent Incidents
        </h2>
        {incidents.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title="No incidents for this endpoint"
            description="No outage incidents have been triggered for this monitor."
          />
        ) : (
          <div className="space-y-2.5">
            {incidents.map((inc) => (
              <div
                key={inc._id}
                className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <p className="text-sm font-medium text-slate-100">{inc.title}</p>
                  <p className="text-xs text-slate-400">
                    Started {formatDateTime(inc.startedAt)}
                    {inc.recoveredAt ? ` · Recovered ${formatDateTime(inc.recoveredAt)}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <SeverityBadge severity={inc.severity} />
                  <IncidentStatusBadge status={inc.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Monitoring History Table */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Monitoring History
            </h2>
            <p className="text-xs text-slate-400">
              {pagination.total || 0} total check records
            </p>
          </div>
        </div>

        {historyData.history.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            No monitoring history available yet.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-xs uppercase text-slate-400 bg-slate-950/50">
                    <th className="py-3 px-4">Checked At</th>
                    <th className="py-3 px-4">Outcome</th>
                    <th className="py-3 px-4">HTTP Status</th>
                    <th className="py-3 px-4">Response Time</th>
                    <th className="py-3 px-4">Error Message</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {historyData.history.map((item) => (
                    <tr key={item._id} className="hover:bg-slate-800/30">
                      <td className="py-3 px-4 text-xs text-slate-300 whitespace-nowrap">
                        {formatDateTime(item.checkedAt)}
                      </td>
                      <td className="py-3 px-4">
                        <OutcomeBadge outcome={item.outcome} />
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-300">
                        {item.statusCode ?? "—"}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-300">
                        {formatResponseTime(item.responseTime)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-400 max-w-md truncate">
                        {item.errorMessage || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {pagination.totalPages > 1 && (
              <div className="px-5 py-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                <span>
                  Page {pagination.page} of {pagination.totalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1 rounded border border-slate-700 disabled:opacity-40 hover:bg-slate-800 text-slate-200 cursor-pointer"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-3 py-1 rounded border border-slate-700 disabled:opacity-40 hover:bg-slate-800 text-slate-200 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
