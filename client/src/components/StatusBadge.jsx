const HEALTH_STYLES = {
  UP: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  DOWN: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  DEGRADED: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  UNKNOWN: "bg-slate-700/40 text-slate-300 border-slate-600/40",
};

const INCIDENT_STATUS_STYLES = {
  OPEN: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  RESOLVED: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
};

const SEVERITY_STYLES = {
  CRITICAL: "bg-rose-600/20 text-rose-300 border-rose-500/40",
  HIGH: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  MEDIUM: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  LOW: "bg-blue-500/15 text-blue-300 border-blue-500/30",
};

const OUTCOME_STYLES = {
  SUCCESS: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  FAILURE: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  TIMEOUT: "bg-amber-500/15 text-amber-300 border-amber-500/30",
};

const METHOD_STYLES = {
  GET: "bg-blue-500/15 text-blue-300 border-blue-500/30",
  POST: "bg-violet-500/15 text-violet-300 border-violet-500/30",
  PUT: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  PATCH: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
  DELETE: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  HEAD: "bg-slate-700/50 text-slate-300 border-slate-600/50",
};

export function HealthBadge({ health = "UNKNOWN" }) {
  const cls = HEALTH_STYLES[health] || HEALTH_STYLES.UNKNOWN;
  const dotColor =
    health === "UP"
      ? "bg-emerald-400"
      : health === "DOWN"
        ? "bg-rose-400"
        : health === "DEGRADED"
          ? "bg-amber-400"
          : "bg-slate-400";

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${cls}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
      {health}
    </span>
  );
}

export function IncidentStatusBadge({ status }) {
  const cls = INCIDENT_STATUS_STYLES[status] || HEALTH_STYLES.UNKNOWN;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${cls}`}
    >
      {status}
    </span>
  );
}

export function SeverityBadge({ severity }) {
  const cls = SEVERITY_STYLES[severity] || SEVERITY_STYLES.MEDIUM;
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${cls}`}
    >
      {severity}
    </span>
  );
}

export function OutcomeBadge({ outcome }) {
  const cls = OUTCOME_STYLES[outcome] || HEALTH_STYLES.UNKNOWN;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${cls}`}
    >
      {outcome}
    </span>
  );
}

export function MethodBadge({ method = "GET" }) {
  const cls = METHOD_STYLES[method] || METHOD_STYLES.GET;
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded font-mono text-xs font-semibold border ${cls}`}
    >
      {method}
    </span>
  );
}
