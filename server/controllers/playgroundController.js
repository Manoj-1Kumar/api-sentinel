const { playgroundRequestSchema } = require("../validators/playgroundValidator");
const { validatePublicUrl } = require("../services/safeUrlService");
const {
  executeSafeHttpRequest,
  MAX_REQUEST_BYTES,
} = require("../services/monitoring/httpRequestService");

const MAX_PREVIEW_BYTES = 200 * 1024; // 200 KB response preview cap

const executePlaygroundRequest = async (req, res, next) => {
  try {
    const validation = playgroundRequestSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const { method, url, headers, body, timeout } = validation.data;

    // Explicit SSRF validation up front so blocked URLs return 400 cleanly.
    try {
      await validatePublicUrl(url);
    } catch (error) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    let requestData;
    const sanitizedHeaders = { ...headers };

    if (method !== "GET" && body !== undefined && body !== null && body !== "") {
      if (typeof body === "string") {
        if (Buffer.byteLength(body, "utf8") > MAX_REQUEST_BYTES) {
          return res.status(413).json({
            success: false,
            message: "Request body exceeds the 512 KB limit",
          });
        }
        requestData = body;
      } else {
        const serialized = JSON.stringify(body);
        if (Buffer.byteLength(serialized, "utf8") > MAX_REQUEST_BYTES) {
          return res.status(413).json({
            success: false,
            message: "Request body exceeds the 512 KB limit",
          });
        }
        requestData = serialized;
        const hasContentType = Object.keys(sanitizedHeaders).some(
          (key) => key.toLowerCase() === "content-type"
        );
        if (!hasContentType) {
          sanitizedHeaders["Content-Type"] = "application/json";
        }
      }
    }

    const startTime = Date.now();

    try {
      const { response, responseTime } = await executeSafeHttpRequest({
        url,
        method,
        timeout,
        headers: sanitizedHeaders,
        data: requestData,
      });

      const rawBuffer = Buffer.isBuffer(response.data)
        ? response.data
        : Buffer.from(response.data || "");
      const sizeBytes = rawBuffer.length;
      const truncated = sizeBytes > MAX_PREVIEW_BYTES;
      const previewBuffer = truncated
        ? rawBuffer.subarray(0, MAX_PREVIEW_BYTES)
        : rawBuffer;

      const contentType = response.headers["content-type"] || "";
      const bodyText = previewBuffer.toString("utf8");

      let parsedBody = bodyText;
      if (!truncated && contentType.toLowerCase().includes("application/json")) {
        try {
          parsedBody = JSON.parse(bodyText);
        } catch {
          parsedBody = bodyText;
        }
      }

      return res.status(200).json({
        success: true,
        result: {
          ok: true,
          statusCode: response.status,
          statusText: response.statusText || "",
          responseTime,
          sizeBytes,
          truncated,
          contentType,
          headers: response.headers,
          body: parsedBody,
        },
      });
    } catch (error) {
      const responseTime = Date.now() - startTime;
      const isTimeout =
        error.code === "ECONNABORTED" ||
        error.code === "ETIMEDOUT" ||
        error.name === "AbortError" ||
        error.name === "TimeoutError";

      return res.status(200).json({
        success: true,
        result: {
          ok: false,
          statusCode: null,
          statusText: isTimeout ? "TIMEOUT" : "NETWORK_ERROR",
          responseTime,
          sizeBytes: 0,
          truncated: false,
          contentType: "",
          headers: {},
          body: null,
          errorMessage: isTimeout ? "Request timed out" : error.message,
        },
      });
    }
  } catch (error) {
    next(error);
  }
};

module.exports = { executePlaygroundRequest };
