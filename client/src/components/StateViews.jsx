import { AlertTriangle, Loader2 } from "lucide-react";

export function LoadingSpinner({ label = "Loading..." }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 gap-3 text-slate-400">
      <Loader2 className="w-7 h-7 animate-spin text-blue-400" />
      <p className="text-sm">{label}</p>
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-rose-200 flex items-center justify-between gap-4">
      <div className="flex items-center gap-2.5 text-sm">
        <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-3 py-1 rounded-lg text-xs font-medium bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 transition-colors cursor-pointer"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-10 text-center flex flex-col items-center">
      {Icon && (
        <div className="w-11 h-11 rounded-xl bg-slate-800/80 border border-slate-700 flex items-center justify-center text-slate-400 mb-3">
          <Icon className="w-5 h-5" />
        </div>
      )}
      <h3 className="text-base font-semibold text-slate-100">{title}</h3>
      {description && (
        <p className="text-sm text-slate-400 mt-1 max-w-md">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function StatCard({ title, value, subtitle, icon: Icon, accent = "blue" }) {
  const accentMap = {
    blue: "text-blue-400 bg-blue-500/10 border-blue-500/20",
    violet: "text-violet-400 bg-violet-500/10 border-violet-500/20",
    emerald: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
    rose: "text-rose-400 bg-rose-500/10 border-rose-500/20",
    amber: "text-amber-400 bg-amber-500/10 border-amber-500/20",
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
          {title}
        </p>
        <p className="text-2xl font-semibold text-slate-100 mt-1.5 tabular-nums">
          {value}
        </p>
        {subtitle && (
          <p className="text-xs text-slate-400 mt-1 truncate">{subtitle}</p>
        )}
      </div>
      {Icon && (
        <div
          className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
            accentMap[accent] || accentMap.blue
          }`}
        >
          <Icon className="w-4 h-4" />
        </div>
      )}
    </div>
  );
}
