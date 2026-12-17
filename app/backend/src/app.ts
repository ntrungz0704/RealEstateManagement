import cors from "@fastify/cors";
import Fastify, { type FastifyInstance } from "fastify";
import { loadEnv, type AppEnv } from "./core/config/env.js";
import {
  checkSqliteHealth,
  createSqliteConnection,
  type SqliteConnection,
} from "./core/db/sqlite.js";
import { registerErrorHandler } from "./core/errors/errorHandler.js";

export interface BuildAppOptions {
  env?: AppEnv;
  logger?: boolean;
}

export interface BuiltApp {
  app: FastifyInstance;
  dbConn: SqliteConnection;
  env: AppEnv;
}

export async function buildApp(
  options: BuildAppOptions = {},
): Promise<BuiltApp> {
  const env = options.env ?? loadEnv();
  const app = Fastify({
    logger: options.logger ?? env.NODE_ENV !== "test",
  });

  await app.register(cors, {
    origin: ["http://127.0.0.1:5173", "http://localhost:5173"],
    credentials: true,
  });

  app.setErrorHandler(registerErrorHandler);

  const dbConn = await createSqliteConnection(
    env.DATABASE_PATH,
    env.SQLITE_BUSY_TIMEOUT_MS,
  );

  app.addHook("onClose", async () => {
    dbConn.close();
  });

  app.get("/api/v1/health", async () => {
    const dbHealth = await checkSqliteHealth(dbConn.client, dbConn.isInMemory);
    return {
      data: {
        status: dbHealth.ok ? "ok" : "degraded",
        service: "real-estate-management-backend",
        wave: "wave-0-scaffolding",
        timestamp: new Date().toISOString(),
        database: dbHealth,
      },
    };
  });

  return { app, dbConn, env };
}
