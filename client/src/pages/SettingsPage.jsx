import { useNavigate } from "react-router-dom";
import { Activity, LogOut, Shield, User } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { API_ORIGIN } from "../services/api";
import { formatDateTime } from "../utils/formatters";

export default function SettingsPage() {
  const { user, socketStatus, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold text-slate-100">Settings</h1>
        <p className="text-sm text-slate-400 mt-0.5">
          Account details, connection status, and platform configuration.
        </p>
      </div>

      {/* User Profile */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
        <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-100">
          <User className="w-4 h-4 text-blue-400" />
          <span>Profile Information</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5">
            <p className="text-xs text-slate-400">Name</p>
            <p className="text-slate-100 font-medium mt-1">
              {user?.name || "—"}
            </p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5">
            <p className="text-xs text-slate-400">Email</p>
            <p className="text-slate-100 font-medium mt-1">
              {user?.email || "—"}
            </p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5">
            <p className="text-xs text-slate-400">Role</p>
            <p className="text-slate-100 font-medium mt-1 uppercase text-xs">
              {user?.role || "user"}
            </p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5">
            <p className="text-xs text-slate-400">Member Since</p>
            <p className="text-slate-100 font-medium mt-1 text-xs">
              {user?.createdAt ? formatDateTime(user.createdAt) : "—"}
            </p>
          </div>
        </div>
      </div>

      {/* Application Info */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
        <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-100">
          <Activity className="w-4 h-4 text-violet-400" />
          <span>Monitoring &amp; Connection</span>
        </div>

        <div className="space-y-3 text-sm">
          <div className="flex items-center justify-between py-2 border-b border-slate-800">
            <span className="text-slate-400">Backend API Origin</span>
            <code className="font-mono text-xs text-slate-200 bg-slate-950 px-2.5 py-1 rounded border border-slate-800">
              {API_ORIGIN}
            </code>
          </div>

          <div className="flex items-center justify-between py-2 border-b border-slate-800">
            <span className="text-slate-400">Real-Time Socket.IO Status</span>
            <span className="font-mono text-xs uppercase text-slate-200">
              {socketStatus}
            </span>
          </div>

          <div className="flex items-center justify-between py-2">
            <span className="text-slate-400">Incident Trigger Rule</span>
            <span className="text-xs text-slate-300">
              3 consecutive failures open an incident; 1 success resolves it
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5 flex items-start gap-2.5 text-xs text-slate-400">
          <Shield className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
          <span>
            Note: Scheduled monitoring runs inside the backend Node process. On
            free-tier hosting platforms that spin down during inactivity, automated
            checks pause while the service is asleep.
          </span>
        </div>
      </div>

      {/* Session / Logout */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-5 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">Session</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Signing out clears your JWT token and closes the Socket.IO stream.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-sm font-medium text-white cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Log Out
        </button>
      </div>
    </div>
  );
}
