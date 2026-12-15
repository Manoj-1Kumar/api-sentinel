import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Eye,
  Loader2,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  Server,
  Trash2,
  Zap,
} from "lucide-react";
import { endpointService } from "../services/endpointService";
import { monitoringService } from "../services/monitoringService";
import { useSocketEvent } from "../hooks/useSocketEvent";
import EndpointFormModal from "../components/EndpointFormModal";
import { EmptyState, ErrorBanner, LoadingSpinner } from "../components/StateViews";
import { HealthBadge, MethodBadge } from "../components/StatusBadge";
import {
  formatRelativeTime,
  formatResponseTime,
  getErrorMessage,
} from "../utils/formatters";

export default function EndpointsPage() {
  const [endpoints, setEndpoints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionMessage, setActionMessage] = useState("");

  const [search, setSearch] = useState("");
  const [healthFilter, setHealthFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEndpoint, setEditingEndpoint] = useState(null);
  const [checkingIds, setCheckingIds] = useState({});
  const [busyId, setBusyId] = useState(null);

  const loadEndpoints = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await endpointService.getAll();
      setEndpoints(data.endpoints || []);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to load endpoints."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await endpointService.getAll();
        if (!active) return;
        setEndpoints(data.endpoints || []);
        setError("");
      } catch (err) {
        if (!active) return;
        setError(getErrorMessage(err, "Failed to load endpoints."));
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const handleEndpointUpdated = useCallback((updated) => {
    setEndpoints((prev) =>
      prev.map((ep) => (ep._id === updated._id ? { ...ep, ...updated } : ep))
    );
  }, []);

  useSocketEvent("endpoint:updated", handleEndpointUpdated);

  const filteredEndpoints = useMemo(() => {
    const query = search.trim().toLowerCase();
    return endpoints.filter((ep) => {
      if (
        query &&
        !ep.name.toLowerCase().includes(query) &&
        !ep.url.toLowerCase().includes(query)
      ) {
        return false;
      }
      if (healthFilter !== "ALL" && ep.health !== healthFilter) {
        return false;
      }
      if (statusFilter === "ENABLED" && !ep.enabled) {
        return false;
      }
      if (statusFilter === "DISABLED" && ep.enabled) {
        return false;
      }
      return true;
    });
  }, [endpoints, search, healthFilter, statusFilter]);

  const handleSaveEndpoint = async (payload) => {
    if (editingEndpoint) {
      const data = await endpointService.update(editingEndpoint._id, payload);
      setEndpoints((prev) =>
        prev.map((ep) => (ep._id === editingEndpoint._id ? data.endpoint : ep))
      );
      setActionMessage(`Updated "${data.endpoint.name}".`);
    } else {
      const data = await endpointService.create(payload);
      setEndpoints((prev) => [data.endpoint, ...prev]);
      setActionMessage(`Added "${data.endpoint.name}".`);
    }
  };

  const handleToggleEnabled = async (endpoint) => {
    setBusyId(endpoint._id);
    setError("");
    try {
      const data = await endpointService.update(endpoint._id, {
        enabled: !endpoint.enabled,
      });
      setEndpoints((prev) =>
        prev.map((ep) => (ep._id === endpoint._id ? data.endpoint : ep))
      );
    } catch (err) {
      setError(getErrorMessage(err, "Failed to update monitoring status."));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (endpoint) => {
    if (!window.confirm(`Delete endpoint "${endpoint.name}" and its history?`)) {
      return;
    }
    setBusyId(endpoint._id);
    setError("");
    try {
      await endpointService.remove(endpoint._id);
      setEndpoints((prev) => prev.filter((ep) => ep._id !== endpoint._id));
      setActionMessage(`Deleted "${endpoint.name}".`);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to delete endpoint."));
    } finally {
      setBusyId(null);
    }
  };

  const handleManualCheck = async (endpoint) => {
    if (!endpoint.enabled) {
      setError("Enable monitoring on this endpoint before running a check.");
      return;
    }
    setCheckingIds((prev) => ({ ...prev, [endpoint._id]: true }));
    setError("");
    try {
      const data = await monitoringService.runCheck(endpoint._id);
      const res = data.result;
      setEndpoints((prev) =>
        prev.map((ep) =>
          ep._id === endpoint._id
            ? {
                ...ep,
                health: res.health,
                lastResponseTime: res.responseTime,
                lastCheckedAt: res.checkedAt || new Date().toISOString(),
                consecutiveFailures: res.consecutiveFailures,
              }
            : ep
        )
      );
      setActionMessage(
        `Checked "${endpoint.name}": ${res.outcome} (${res.responseTime}ms)`
      );
    } catch (err) {
      setError(getErrorMessage(err, "Manual check failed."));
    } finally {
      setCheckingIds((prev) => ({ ...prev, [endpoint._id]: false }));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-100">Endpoints</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Configure monitored APIs, run manual probes, and inspect health.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingEndpoint(null);
            setModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-medium text-white transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Endpoint
        </button>
      </div>

      <ErrorBanner message={error} onRetry={loadEndpoints} />

      {actionMessage && (
        <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-2.5 text-sm text-blue-200 flex items-center justify-between">
          <span>{actionMessage}</span>
          <button
            type="button"
            onClick={() => setActionMessage("")}
            className="text-xs text-blue-300 hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search endpoints by name or URL..."
            className="w-full rounded-lg border border-slate-700 bg-slate-950 pl-9 pr-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by health"
          value={healthFilter}
          onChange={(e) => setHealthFilter(e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200 focus:border-blue-500 focus:outline-none"
        >
          <option value="ALL">All health states</option>
          <option value="UP">UP</option>
          <option value="DEGRADED">DEGRADED</option>
          <option value="DOWN">DOWN</option>
          <option value="UNKNOWN">UNKNOWN</option>
        </select>

        <select
          aria-label="Filter by monitoring status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-200 focus:border-blue-500 focus:outline-none"
        >
          <option value="ALL">All status</option>
          <option value="ENABLED">Enabled only</option>
          <option value="DISABLED">Paused only</option>
        </select>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading endpoints..." />
      ) : filteredEndpoints.length === 0 ? (
        <EmptyState
          icon={Server}
          title={endpoints.length === 0 ? "No endpoints yet" : "No matching endpoints"}
          description={
            endpoints.length === 0
              ? "Add your first public HTTP/HTTPS endpoint to start monitoring."
              : "Try adjusting your search query or filters."
          }
          action={
            endpoints.length === 0 && (
              <button
                type="button"
                onClick={() => {
                  setEditingEndpoint(null);
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-medium text-white cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Endpoint
              </button>
            )
          }
        />
      ) : (
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-xs font-medium uppercase tracking-wider text-slate-400 bg-slate-950/50">
                  <th className="py-3 px-4">Endpoint</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4">Health</th>
                  <th className="py-3 px-4">Response Time</th>
                  <th className="py-3 px-4">Last Checked</th>
                  <th className="py-3 px-4">Monitoring</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-sm">
                {filteredEndpoints.map((ep) => {
                  const isChecking = Boolean(checkingIds[ep._id]);
                  const isBusy = busyId === ep._id;

                  return (
                    <tr
                      key={ep._id}
                      className="hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-4 max-w-xs">
                        <Link
                          to={`/endpoints/${ep._id}`}
                          className="font-medium text-slate-100 hover:text-blue-400 block truncate"
                        >
                          {ep.name}
                        </Link>
                        <p className="text-xs text-slate-400 font-mono truncate">
                          {ep.url}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <MethodBadge method={ep.method} />
                      </td>
                      <td className="py-3.5 px-4">
                        <HealthBadge health={ep.health} />
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-300">
                        {formatResponseTime(ep.lastResponseTime)}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-400 whitespace-nowrap">
                        {formatRelativeTime(ep.lastCheckedAt)}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                            ep.enabled
                              ? "bg-blue-500/15 text-blue-300"
                              : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {ep.enabled ? `Active (${ep.interval}s)` : "Paused"}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleManualCheck(ep)}
                            disabled={isChecking || !ep.enabled}
                            title="Run manual check"
                            className="p-1.5 rounded-lg text-slate-300 hover:text-blue-300 hover:bg-blue-500/10 disabled:opacity-40 cursor-pointer"
                          >
                            {isChecking ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Zap className="w-4 h-4" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleEnabled(ep)}
                            disabled={isBusy}
                            title={ep.enabled ? "Pause monitoring" : "Resume monitoring"}
                            className="p-1.5 rounded-lg text-slate-300 hover:text-amber-300 hover:bg-amber-500/10 disabled:opacity-40 cursor-pointer"
                          >
                            {ep.enabled ? (
                              <Pause className="w-4 h-4" />
                            ) : (
                              <Play className="w-4 h-4" />
                            )}
                          </button>

                          <Link
                            to={`/endpoints/${ep._id}`}
                            title="View details"
                            className="p-1.5 rounded-lg text-slate-300 hover:text-slate-100 hover:bg-slate-800"
                          >
                            <Eye className="w-4 h-4" />
                          </Link>

                          <button
                            type="button"
                            onClick={() => {
                              setEditingEndpoint(ep);
                              setModalOpen(true);
                            }}
                            title="Edit endpoint"
                            className="p-1.5 rounded-lg text-slate-300 hover:text-violet-300 hover:bg-violet-500/10 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDelete(ep)}
                            disabled={isBusy}
                            title="Delete endpoint"
                            className="p-1.5 rounded-lg text-slate-300 hover:text-rose-300 hover:bg-rose-500/10 disabled:opacity-40 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <EndpointFormModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSaveEndpoint}
        initialEndpoint={editingEndpoint}
      />
    </div>
  );
}
