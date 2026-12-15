const { z } = require("zod");

const createEndpointSchema = z.object({
  name: z.string().trim().min(2).max(100),

  url: z.string().url(),

  method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"])
    .default("GET"),

  interval: z.number().int().min(30).max(3600).default(60),

  timeout: z.number().int().min(1000).max(30000).default(10000),

  expectedStatusCodes: z
    .array(z.number().int().min(100).max(599))
    .min(1)
    .max(10)
    .default([200]),

  enabled: z.boolean().default(true),
});

const updateEndpointSchema = createEndpointSchema.partial();

module.exports = {
  createEndpointSchema,
  updateEndpointSchema,
};