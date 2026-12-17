import cors from "@fastify/cors";
import Fastify, { type FastifyInstance } from "fastify";
import { loadEnv, type AppEnv } from "./core/config/env.js";
import { applyAuthMigrations } from "./core/db/migrate.js";
import {
  checkSqliteHealth,
  createSqliteConnection,
  type SqliteConnection,
} from "./core/db/sqlite.js";
import { registerErrorHandler } from "./core/errors/errorHandler.js";
import { registerAuthRoutes } from "./modules/auth/auth.routes.js";
import { registerSearchRoutes } from "./modules/search/search.routes.js";
import {
  AuthService,
  type AuthCryptoDeps,
} from "./modules/auth/auth.service.js";

export interface BuildAppOptions {
  env?: AppEnv;
  logger?: boolean;
  clock?: () => Date;
  authCryptoDeps?: Partial<AuthCryptoDeps>;
}

export interface BuiltApp {
  app: FastifyInstance;
  dbConn: SqliteConnection;
  env: AppEnv;
  authService: AuthService;
}

export async function buildApp(
  options: BuildAppOptions = {},
): Promise<BuiltApp> {
  const env = options.env ?? loadEnv();
  const app = Fastify({
    logger: options.logger ?? env.NODE_ENV !== "test",
  });

  // R-05: Single canonical local origin matching Vite (--host 127.0.0.1) & SameSite=Strict cookie
  await app.register(cors, {
    origin: ["http://127.0.0.1:5173"],
    credentials: true,
  });

  app.setErrorHandler(registerErrorHandler);

  const dbConn = await createSqliteConnection(
    env.DATABASE_PATH,
    env.SQLITE_BUSY_TIMEOUT_MS,
  );
  await applyAuthMigrations(dbConn.client);

  const authService = new AuthService(
    dbConn.db,
    dbConn.client,
    {
      sessionTimeoutHours: env.SESSION_TIMEOUT_HOURS,
      loginMaxAttempts: env.LOGIN_MAX_ATTEMPTS,
      loginLockoutMinutes: env.LOGIN_LOCKOUT_MINUTES,
    },
    options.clock,
    options.authCryptoDeps,
  );

  registerAuthRoutes(app, authService);
  registerSearchRoutes(app, authService);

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

  return { app, dbConn, env, authService };
}
