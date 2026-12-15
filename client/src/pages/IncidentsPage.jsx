import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertOctagon, CheckCircle2, Info, X } from "lucide-react";
import { incidentService } from "../services/incidentService";
import { useSocketEvent } from "../hooks/useSocketEvent";
import { EmptyState, ErrorBanner, LoadingSpinner } from "../components/StateViews";
import { IncidentStatusBadge, SeverityBadge } from "../components/StatusBadge";
import {
  formatDateTime,
  formatDurationBetween,
  getErrorMessage,
} from "../utils/formatters";

export default function IncidentsPage() {
  const [incidents, setIncidents] = useState([]);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedIncident, setSelectedIncident] = useState(null);

  const loadIncidents = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = statusFilter !== "ALL" ? { status: statusFilter } : {};
      const data = await incidentService.getAll(params);
      setIncidents(data.incidents || []);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load incidents."));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const params = statusFilter !== "ALL" ? { status: statusFilter } : {};
        const data = await incidentService.getAll(params);
        if (!active) return;
        setIncidents(data.incidents || []);
        setError("");
      } catch (err) {
        if (!active) return;
        setError(getErrorMessage(err, "Failed to load incidents."));
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [statusFilter]);

  const handleIncidentCreated = useCallback(
    (incident) => {
      if (statusFilter === "RESOLVED") return;
      setIncidents((prev) => [
        incident,
        ...prev.filter((item) => item._id !== incident._id),
      ]);
    },
    [statusFilter]
  );

  const handleIncidentResolved = useCallback(
    (incident) => {
      setIncidents((prev) => {
        if (statusFilter === "OPEN") {
          return prev.filter((item) => item._id !== incident._id);
        }
        const exists = prev.some((item) => item._id === incident._id);
        if (!exists && statusFilter !== "OPEN") {
          return [incident, ...prev];
        }
        return prev.map((item) => (item._id === incident._id ? incident : item));
      });
    },
    [statusFilter]
  );

  useSocketEvent("incident:created", handleIncidentCreated);
  useSocketEvent("incident:resolved", handleIncidentResolved);

  const openIncidentDetails = async (incidentId) => {
    try {
      const data = await incidentService.getById(incidentId);
      setSelectedIncident(data.incident);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load incident details."));
    }
  };

  const counts = useMemo(() => {
    const open = incidents.filter((i) => i.status === "OPEN").length;
    const resolved = incidents.filter((i) => i.status === "RESOLVED").length;
    return { open, resolved };
  }, [incidents]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-100">Incidents</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Automatically triggered after 3 consecutive failed checks and resolved upon recovery.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-1">
          {[
            { value: "ALL", label: "All" },
            { value: "OPEN", label: "Open" },
            { value: "RESOLVED", label: "Resolved" },
          ].map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setStatusFilter(tab.value)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                statusFilter === tab.value
                  ? "bg-blue-600 text-white"
                  : "text-slate-400 hover:text-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <ErrorBanner message={error} onRetry={loadIncidents} />

      {!loading && incidents.length > 0 && statusFilter === "ALL" && (
        <div className="flex flex-wrap gap-3 text-xs text-slate-400">
          <span className="px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900">
            Total: <strong className="text-slate-100">{incidents.length}</strong>
          </span>
          <span className="px-3 py-1.5 rounded-lg border border-rose-500/20 bg-rose-500/10 text-rose-200">
            Open: <strong>{counts.open}</strong>
          </span>
          <span className="px-3 py-1.5 rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-200">
            Resolved: <strong>{counts.resolved}</strong>
          </span>
        </div>
      )}

      {loading ? (
        <LoadingSpinner label="Loading incidents..." />
      ) : incidents.length === 0 ? (
        <EmptyState
          icon={statusFilter === "OPEN" ? CheckCircle2 : AlertOctagon}
          title={
            statusFilter === "OPEN"
              ? "No open incidents"
              : "No incidents found"
          }
          description="All monitored endpoints are operating without active outage alerts."
        />
      ) : (
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs uppercase text-slate-400 bg-slate-950/50">
                  <th className="py-3 px-4">Incident Title</th>
                  <th className="py-3 px-4">Endpoint</th>
                  <th className="py-3 px-4">Severity</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Started</th>
                  <th className="py-3 px-4">Recovered</th>
                  <th className="py-3 px-4">Duration</th>
                  <th className="py-3 px-4 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {incidents.map((inc) => (
                  <tr key={inc._id} className="hover:bg-slate-800/40">
                    <td className="py-3.5 px-4 font-medium text-slate-100">
                      {inc.title}
                    </td>
                    <td className="py-3.5 px-4">
                      {inc.endpointId?._id ? (
                        <Link
                          to={`/endpoints/${inc.endpointId._id}`}
                          className="text-blue-400 hover:text-blue-300"
                        >
                          {inc.endpointId.name}
                        </Link>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <SeverityBadge severity={inc.severity} />
                    </td>
                    <td className="py-3.5 px-4">
                      <IncidentStatusBadge status={inc.status} />
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-300 whitespace-nowrap">
                      {formatDateTime(inc.startedAt)}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-400 whitespace-nowrap">
                      {inc.recoveredAt ? formatDateTime(inc.recoveredAt) : "Ongoing"}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-300 whitespace-nowrap">
                      {formatDurationBetween(inc.startedAt, inc.recoveredAt)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openIncidentDetails(inc._id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs text-slate-200 cursor-pointer"
                      >
                        <Info className="w-3.5 h-3.5" />
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selectedIncident && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70">
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-100">
                  {selectedIncident.title}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {selectedIncident.endpointId?.url}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedIncident(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <SeverityBadge severity={selectedIncident.severity} />
              <IncidentStatusBadge status={selectedIncident.status} />
              <span className="text-xs text-slate-400 font-mono">
                {selectedIncident.type}
              </span>
            </div>

            <p className="text-sm text-slate-300 bg-slate-950 rounded-lg border border-slate-800 p-3">
              {selectedIncident.description || "No additional details recorded."}
            </p>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <p className="text-slate-400">Started At</p>
                <p className="text-slate-100 mt-1">
                  {formatDateTime(selectedIncident.startedAt)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <p className="text-slate-400">Recovered At</p>
                <p className="text-slate-100 mt-1">
                  {selectedIncident.recoveredAt
                    ? formatDateTime(selectedIncident.recoveredAt)
                    : "Still Open"}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
