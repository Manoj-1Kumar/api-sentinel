import { useState } from "react";
import { Loader2, X } from "lucide-react";
import { getErrorMessage, isValidHttpUrl } from "../utils/formatters";

const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"];

function EndpointFormContent({ onClose, onSubmit, initialEndpoint }) {
  const isEditing = Boolean(initialEndpoint);

  const [name, setName] = useState(() => initialEndpoint?.name || "");
  const [url, setUrl] = useState(() => initialEndpoint?.url || "");
  const [method, setMethod] = useState(() => initialEndpoint?.method || "GET");
  const [interval, setInterval] = useState(() =>
    String(initialEndpoint?.interval ?? 60)
  );
  const [timeout, setTimeout] = useState(() =>
    String(initialEndpoint?.timeout ?? 10000)
  );
  const [expectedStatusCodes, setExpectedStatusCodes] = useState(() =>
    Array.isArray(initialEndpoint?.expectedStatusCodes)
      ? initialEndpoint.expectedStatusCodes.join(", ")
      : "200"
  );
  const [enabled, setEnabled] = useState(() => initialEndpoint?.enabled ?? true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const trimmedName = name.trim();
    const trimmedUrl = url.trim();

    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setError("Endpoint name must be between 2 and 100 characters.");
      return;
    }

    if (!isValidHttpUrl(trimmedUrl)) {
      setError("Please enter a valid public HTTP or HTTPS URL.");
      return;
    }

    const parsedInterval = Number(interval);
    if (!Number.isInteger(parsedInterval) || parsedInterval < 30 || parsedInterval > 3600) {
      setError("Monitoring interval must be an integer between 30 and 3600 seconds.");
      return;
    }

    const parsedTimeout = Number(timeout);
    if (!Number.isInteger(parsedTimeout) || parsedTimeout < 1000 || parsedTimeout > 30000) {
      setError("Timeout must be an integer between 1000 and 30000 ms.");
      return;
    }

    const codes = expectedStatusCodes
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => !Number.isNaN(n));

    if (
      codes.length === 0 ||
      codes.length > 10 ||
      codes.some((c) => !Number.isInteger(c) || c < 100 || c > 599)
    ) {
      setError("Expected status codes must be 1 to 10 valid HTTP status codes (100–599).");
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        name: trimmedName,
        url: trimmedUrl,
        method,
        interval: parsedInterval,
        timeout: parsedTimeout,
        expectedStatusCodes: codes,
        enabled,
      });
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, "Failed to save endpoint."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="endpoint-modal-title"
        className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl max-h-[92vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <h2 id="endpoint-modal-title" className="text-lg font-semibold text-slate-100">
            {isEditing ? "Edit Endpoint" : "Add Monitored Endpoint"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-200"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
          <div>
            <label
              htmlFor="endpoint-name"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Endpoint name
            </label>
            <input
              id="endpoint-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Production Auth API"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="endpoint-method"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Method
              </label>
              <select
                id="endpoint-method"
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                {HTTP_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="endpoint-url"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Public URL
              </label>
              <input
                id="endpoint-url"
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://api.example.com/health"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="endpoint-interval"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Interval (seconds, 30–3600)
              </label>
              <input
                id="endpoint-interval"
                type="number"
                min={30}
                max={3600}
                value={interval}
                onChange={(e) => setInterval(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="endpoint-timeout"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Timeout (ms, 1000–30000)
              </label>
              <input
                id="endpoint-timeout"
                type="number"
                min={1000}
                max={30000}
                step={500}
                value={timeout}
                onChange={(e) => setTimeout(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="endpoint-status-codes"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Expected HTTP status codes (comma-separated)
            </label>
            <input
              id="endpoint-status-codes"
              type="text"
              value={expectedStatusCodes}
              onChange={(e) => setExpectedStatusCodes(e.target.value)}
              placeholder="200, 204"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="w-4 h-4 rounded border-slate-700 bg-slate-950 accent-blue-600"
            />
            <span>Enable automatic scheduled monitoring</span>
          </label>

          <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-700 text-sm text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-sm font-medium text-white flex items-center gap-2 cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {submitting
                ? "Saving..."
                : isEditing
                  ? "Save Changes"
                  : "Create Endpoint"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function EndpointFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialEndpoint = null,
}) {
  if (!isOpen) return null;

  return (
    <EndpointFormContent
      key={initialEndpoint?._id || "new"}
      onClose={onClose}
      onSubmit={onSubmit}
      initialEndpoint={initialEndpoint}
    />
  );
}
