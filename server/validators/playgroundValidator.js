const { z } = require("zod");

const FORBIDDEN_HEADERS = new Set([
  "host",
  "connection",
  "content-length",
  "transfer-encoding",
  "upgrade",
  "keep-alive",
  "proxy-connection",
  "proxy-authorization",
  "te",
  "trailer",
]);

const playgroundRequestSchema = z.object({
  method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]).default("GET"),
  url: z.string().trim().min(1, "URL is required").max(2048).url("Enter a valid URL"),
  headers: z
    .record(
      z
        .string()
        .trim()
        .min(1)
        .max(100)
        .refine((name) => !/[\r\n:]/.test(name), "Invalid header name")
        .refine(
          (name) => !FORBIDDEN_HEADERS.has(name.toLowerCase()),
          "Restricted header name is not allowed"
        ),
      z
        .string()
        .max(2000)
        .refine((val) => !/[\r\n]/.test(val), "Invalid header value")
    )
    .optional()
    .default({})
    .refine(
      (obj) => Object.keys(obj).length <= 20,
      "A maximum of 20 headers is allowed"
    ),
  body: z
    .union([z.string(), z.record(z.string(), z.unknown()), z.array(z.unknown()), z.null()])
    .optional(),
  timeout: z.number().int().min(1000).max(15000).default(10000),
});

module.exports = { playgroundRequestSchema, FORBIDDEN_HEADERS };
