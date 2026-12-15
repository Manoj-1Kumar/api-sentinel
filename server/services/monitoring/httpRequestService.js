const axios = require("axios");
const http = require("http");
const https = require("https");

const { validatePublicUrl } = require("../safeUrlService");

const MAX_RESPONSE_BYTES = 1024 * 1024; // 1 MB
const MAX_REQUEST_BYTES = 512 * 1024; // 512 KB

/**
 * Shared SSRF-safe HTTP executor used by both endpoint monitoring and the API playground.
 */
const executeSafeHttpRequest = async ({
  url,
  method = "GET",
  timeout = 10000,
  headers = {},
  data = undefined,
  maxResponseBytes = MAX_RESPONSE_BYTES,
}) => {
  const startTime = Date.now();
  const target = await validatePublicUrl(url);

  // Force the socket connection to use the validated IP (guards against DNS rebinding).
  const pinnedLookup = (hostname, options, callback) => {
    if (hostname.toLowerCase() !== target.hostname.toLowerCase()) {
      return callback(new Error("Unexpected hostname"));
    }

    if (options && options.all) {
      return callback(null, [
        {
          address: target.address,
          family: target.family,
        },
      ]);
    }

    callback(null, target.address, target.family);
  };

  const agentOptions = {
    lookup: pinnedLookup,
    keepAlive: false,
  };

  const agent =
    target.parsedUrl.protocol === "https:"
      ? new https.Agent(agentOptions)
      : new http.Agent(agentOptions);

  const response = await axios({
    url: target.parsedUrl.toString(),
    method,
    headers,
    data,
    timeout,
    signal: AbortSignal.timeout(timeout),

    httpAgent: target.parsedUrl.protocol === "http:" ? agent : undefined,
    httpsAgent: target.parsedUrl.protocol === "https:" ? agent : undefined,

    // Never automatically follow redirects to prevent redirect-based SSRF bypasses.
    maxRedirects: 0,

    // Enforce strict request/response size caps.
    maxContentLength: maxResponseBytes,
    maxBodyLength: MAX_REQUEST_BYTES,

    responseType: "arraybuffer",

    // Treat every HTTP status code as an HTTP response rather than throwing.
    validateStatus: () => true,

    // Prevent proxy environment variables from bypassing the pinned socket.
    proxy: false,
  });

  const responseTime = Date.now() - startTime;

  return {
    response,
    responseTime,
  };
};

const executeHttpCheck = async (endpoint) => {
  const startTime = Date.now();

  try {
    const { response, responseTime } = await executeSafeHttpRequest({
      url: endpoint.url,
      method: endpoint.method,
      timeout: endpoint.timeout,
    });

    const isExpectedStatus = endpoint.expectedStatusCodes.includes(
      response.status
    );

    return {
      statusCode: response.status,
      responseTime,
      outcome: isExpectedStatus ? "SUCCESS" : "FAILURE",
      errorMessage: isExpectedStatus
        ? null
        : `Unexpected HTTP status: ${response.status}`,
    };
  } catch (error) {
    const responseTime = Date.now() - startTime;

    const isTimeout =
      error.code === "ECONNABORTED" ||
      error.code === "ETIMEDOUT" ||
      error.name === "AbortError" ||
      error.name === "TimeoutError";

    return {
      statusCode: null,
      responseTime,
      outcome: isTimeout ? "TIMEOUT" : "FAILURE",
      errorMessage: isTimeout ? "Request timed out" : error.message,
    };
  }
};

module.exports = {
  executeSafeHttpRequest,
  executeHttpCheck,
  MAX_RESPONSE_BYTES,
  MAX_REQUEST_BYTES,
};