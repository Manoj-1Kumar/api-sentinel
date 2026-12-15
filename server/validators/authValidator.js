const { z } = require("zod");

const registerSchema = z.object({
  name: z.string().trim().min(2).max(50),

  email: z.string().trim().email().max(254),

  password: z
    .string()
    .min(8, "Password must contain at least 8 characters")
    .max(72, "Password must not exceed 72 characters"),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(254),

  password: z.string().min(1, "Password is required").max(72),
});

module.exports = {
  registerSchema,
  loginSchema,
};