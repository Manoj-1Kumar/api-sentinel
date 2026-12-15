import { useState } from "react";
import { Loader2, Plus, Send, ShieldCheck, Trash2 } from "lucide-react";
import { playgroundService } from "../services/playgroundService";
import { ErrorBanner } from "../components/StateViews";
import { getErrorMessage, isValidHttpUrl } from "../utils/formatters";

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];

export default function PlaygroundPage() {
  const [method, setMethod] = useState("GET");
  const [url, setUrl] = useState("https://httpbin.org/get");
  const [headers, setHeaders] = useState([
    { key: "Accept", value: "application/json" },
  ]);
  const [bodyText, setBodyText] = useState('{\n  "ping": "api-sentinel"\n}');
  const [activeTab, setActiveTab] = useState("body");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [response, setResponse] = useState(null);

  const addHeaderRow = () => {
    setHeaders((prev) => [...prev, { key: "", value: "" }]);
  };

  const updateHeaderRow = (index, field, val) => {
    setHeaders((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: val } : row))
    );
  };

  const removeHeaderRow = (index) => {
    setHeaders((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSend = async (e) => {
    e.preventDefault();
    setError("");

    const trimmedUrl = url.trim();
    if (!isValidHttpUrl(trimmedUrl)) {
      setError("Enter a valid public HTTP or HTTPS URL.");
      return;
    }

    const headerObj = {};
    for (const row of headers) {
      const k = row.key.trim();
      if (k) {
        headerObj[k] = row.value;
      }
    }

    let parsedBody;
    if (method !== "GET" && bodyText.trim()) {
      try {
        parsedBody = JSON.parse(bodyText);
      } catch {
        setError("Request body must be valid JSON.");
        return;
      }
    }

    setSending(true);
    try {
      const data = await playgroundService.execute({
        method,
        url: trimmedUrl,
        headers: headerObj,
        body: parsedBody,
      });
      setResponse(data.result);
    } catch (err) {
      setError(getErrorMessage(err, "Request failed."));
    } finally {
      setSending(false);
    }
  };

  const statusBadgeColor = (code) => {
    if (!code) return "bg-rose-500/15 text-rose-300 border-rose-500/30";
    if (code >= 200 && code < 300)
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
    if (code >= 300 && code < 400)
      return "bg-amber-500/15 text-amber-300 border-amber-500/30";
    return "bg-rose-500/15 text-rose-300 border-rose-500/30";
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-100">
          API Testing Playground
        </h1>
        <p className="text-sm text-slate-400 mt-0.5">
          Test public APIs safely through the backend SSRF-protected request proxy.
        </p>
      </div>

      <div className="rounded-xl border border-blue-500/25 bg-blue-500/5 px-4 py-3 flex items-center gap-3 text-xs text-blue-200">
        <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0" />
        <span>
          Requests execute server-side via <code className="font-mono">/api/playground/execute</code>{" "}
          with DNS-rebinding IP pinning, automatic redirect disabling, response size caps,
          and internal/private network blocking.
        </span>
      </div>

      <ErrorBanner message={error} />

      <form
        onSubmit={handleSend}
        className="rounded-xl border border-slate-800 bg-slate-900/80 p-5 space-y-5"
      >
        <div className="flex flex-col sm:flex-row gap-3">
          <select
            aria-label="HTTP method"
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            className="sm:w-32 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm font-mono font-semibold text-slate-100 focus:border-blue-500 focus:outline-none"
          >
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://api.example.com/v1/resource"
            className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm font-mono text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
          />

          <button
            type="submit"
            disabled={sending}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-sm font-medium text-white cursor-pointer"
          >
            {sending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            {sending ? "Sending..." : "Send Request"}
          </button>
        </div>

        {/* Headers Editor */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Headers
            </h2>
            <button
              type="button"
              onClick={addHeaderRow}
              className="inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Header
            </button>
          </div>

          <div className="space-y-2">
            {headers.map((row, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2">
                <input
                  type="text"
                  value={row.key}
                  onChange={(e) => updateHeaderRow(idx, "key", e.target.value)}
                  placeholder="Header Name"
                  className="col-span-5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-mono text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                />
                <input
                  type="text"
                  value={row.value}
                  onChange={(e) => updateHeaderRow(idx, "value", e.target.value)}
                  placeholder="Value"
                  className="col-span-6 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-mono text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => removeHeaderRow(idx)}
                  aria-label="Remove header"
                  className="col-span-1 flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* JSON Request Body */}
        {method !== "GET" && (
          <div>
            <label
              htmlFor="playground-body"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2"
            >
              JSON Request Body
            </label>
            <textarea
              id="playground-body"
              rows={6}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-xs font-mono text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </div>
        )}
      </form>

      {/* Response Panel */}
      {response && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold border ${statusBadgeColor(
                  response.statusCode
                )}`}
              >
                {response.statusCode
                  ? `${response.statusCode} ${response.statusText}`
                  : response.statusText}
              </span>
              <span className="text-xs text-slate-400">
                Time:{" "}
                <strong className="text-slate-200 font-mono">
                  {response.responseTime} ms
                </strong>
              </span>
              <span className="text-xs text-slate-400">
                Size:{" "}
                <strong className="text-slate-200 font-mono">
                  {response.sizeBytes} bytes
                </strong>
              </span>
            </div>

            <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-1">
              <button
                type="button"
                onClick={() => setActiveTab("body")}
                className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                  activeTab === "body"
                    ? "bg-blue-600 text-white"
                    : "text-slate-400 hover:text-slate-100"
                }`}
              >
                Body
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("headers")}
                className={`px-3 py-1 rounded text-xs font-medium cursor-pointer ${
                  activeTab === "headers"
                    ? "bg-blue-600 text-white"
                    : "text-slate-400 hover:text-slate-100"
                }`}
              >
                Headers ({Object.keys(response.headers || {}).length})
              </button>
            </div>
          </div>

          <div className="p-5">
            {!response.ok ? (
              <p className="text-sm text-rose-300 font-mono">
                {response.errorMessage || "Request failed."}
              </p>
            ) : activeTab === "body" ? (
              <>
                {response.truncated && (
                  <p className="text-xs text-amber-300 mb-2">
                    Response preview truncated to 200 KB.
                  </p>
                )}
                <pre className="rounded-lg border border-slate-800 bg-slate-950 p-4 text-xs font-mono text-slate-200 overflow-x-auto max-h-96">
                  {typeof response.body === "object"
                    ? JSON.stringify(response.body, null, 2)
                    : response.body || "(Empty response body)"}
                </pre>
              </>
            ) : (
              <pre className="rounded-lg border border-slate-800 bg-slate-950 p-4 text-xs font-mono text-slate-200 overflow-x-auto max-h-96">
                {JSON.stringify(response.headers, null, 2)}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
