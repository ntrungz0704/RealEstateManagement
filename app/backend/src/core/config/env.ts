import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  HOST: z.literal("127.0.0.1").default("127.0.0.1"),
  PORT: z.coerce.number().int().min(1024).max(65535).default(3001),
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  DATA_DIR: z.string().min(1).default("./data"),
  DATABASE_PATH: z.string().min(1).default("./data/db/app.sqlite"),
  SQLITE_BUSY_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(100)
    .max(60000)
    .default(5000),
  SESSION_TIMEOUT_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  LOGIN_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(20).default(5),
  LOGIN_LOCKOUT_MINUTES: z.coerce.number().int().min(1).max(120).default(15),
  MAX_IMAGE_UPLOAD_MB: z.coerce.number().int().min(1).max(50).default(10),
  MAX_PDF_UPLOAD_MB: z.coerce.number().int().min(1).max(100).default(20),
});

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(raw: NodeJS.ProcessEnv = process.env): AppEnv {
  return envSchema.parse(raw);
}
