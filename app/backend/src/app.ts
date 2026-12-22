import fs from "node:fs";
import path from "node:path";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import Fastify, { type FastifyInstance } from "fastify";
import { loadEnv, type AppEnv } from "./core/config/env.js";
import {
  applyAuthMigrations,
  applyCustomerMigrations,
  applyDealAndViewingMigrations,
  applyFinanceMigrations,
  applyFollowUpMigrations,
  applyMarketingMigrations,
  applyPropertyImageMigrations,
  applyPropertyMigrations,
  applySourceMigrations,
} from "./core/db/migrate.js";
import {
  checkSqliteHealth,
  createSqliteConnection,
  type SqliteConnection,
} from "./core/db/sqlite.js";
import { registerErrorHandler } from "./core/errors/errorHandler.js";
import { appMaintenanceLock } from "./modules/backup/backup.lock.js";
import { RestoreService } from "./modules/backup/restore.service.js";
import { registerAuthRoutes } from "./modules/auth/auth.routes.js";
import { registerSearchRoutes } from "./modules/search/search.routes.js";
import { registerHistoryRoutes } from "./modules/property/history.routes.js";
import { HistoryService } from "./modules/property/history.service.js";
import { registerMediaRoutes } from "./modules/property/media.routes.js";
import { PropertyImageService } from "./modules/property/propertyImage.service.js";
import { ImageFetchService } from "./modules/property/imageFetch.service.js";
import { ImageRecoveryService } from "./modules/property/imageRecovery.service.js";
import { ThumbnailCacheService } from "./modules/property/thumbnailCache.service.js";
import { registerPropertyImageRoutes } from "./modules/property/propertyImage.routes.js";
import { MediaService } from "./modules/property/media.service.js";
import { registerNaturalLanguageSearchRoutes } from "./modules/property/naturalLanguageSearch.routes.js";
import { NaturalLanguageSearchService } from "./modules/property/naturalLanguageSearch.service.js";
import { registerPropertyRoutes } from "./modules/property/property.routes.js";
import { PropertyService } from "./modules/property/property.service.js";
import { registerVerificationRoutes } from "./modules/property/verification.routes.js";
import { VerificationService } from "./modules/property/verification.service.js";
import { registerSourceRoutes } from "./modules/source/source.routes.js";
import { ImportService } from "./modules/import/import.service.js";
import { registerImportRoutes } from "./modules/import/import.routes.js";
import { CollectionService } from "./modules/collection/collection.service.js";
import { registerCollectionRoutes } from "./modules/collection/collection.routes.js";
import type { SecureFetchOptions } from "./modules/collection/url-security.js";
import { applyDuplicateMigrations } from "./modules/duplicate/duplicate.migrations.js";
import { DuplicateService } from "./modules/duplicate/duplicate.service.js";
import { registerDuplicateRoutes } from "./modules/duplicate/duplicate.routes.js";
import { registerCustomerRoutes } from "./modules/customer/customer.routes.js";
import { CustomerService } from "./modules/customer/customer.service.js";
import { registerFollowUpRoutes } from "./modules/followup/followup.routes.js";
import { FollowUpService } from "./modules/followup/followup.service.js";
import { registerDashboardRoutes } from "./modules/dashboard/dashboard.routes.js";
import { registerBackupRoutes } from "./modules/backup/backup.routes.js";
import { DashboardService } from "./modules/dashboard/dashboard.service.js";
import { registerShortlistRoutes } from "./modules/shortlist/shortlist.routes.js";
import { ShortlistService } from "./modules/shortlist/shortlist.service.js";
import { registerDealRoutes } from "./modules/deal/deal.routes.js";
import { DealService } from "./modules/deal/deal.service.js";
import { registerViewingRoutes } from "./modules/viewing/viewing.routes.js";
import { ViewingService } from "./modules/viewing/viewing.service.js";
import { registerFinanceRoutes } from "./modules/finance/finance.routes.js";
import { FinanceService } from "./modules/finance/finance.service.js";
import { registerMatchingRoutes } from "./modules/matching/matching.routes.js";
import { MatchingService } from "./modules/matching/matching.service.js";
import { registerMarketingRoutes } from "./modules/marketing/marketing.routes.js";
import { MarketingService } from "./modules/marketing/marketing.service.js";
import { SourceService } from "./modules/source/source.service.js";
import {
  AuthService,
  type AuthCryptoDeps,
} from "./modules/auth/auth.service.js";

export interface BuildAppOptions {
  env?: AppEnv;
  logger?: boolean;
  clock?: () => Date;
  authCryptoDeps?: Partial<AuthCryptoDeps>;
  collectionFetchOptions?: SecureFetchOptions;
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

  // R-05 + OD-AUTH-EXT-01: Exact local origins + registered Extension IDs (fail-closed, no wildcards)
  const ALLOWED_WEB_ORIGINS = new Set([
    "http://127.0.0.1:5173",
    "http://localhost:5173",
  ]);
  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin) {
        cb(null, false);
        return;
      }
      if (ALLOWED_WEB_ORIGINS.has(origin)) {
        cb(null, true);
        return;
      }
      try {
        const parsed = new URL(origin);
        if (
          (parsed.protocol === "chrome-extension:" ||
            parsed.protocol === "moz-extension:") &&
          !parsed.port &&
          (!parsed.pathname || parsed.pathname === "/")
        ) {
          const extId = parsed.hostname.toLowerCase();
          const allowlistRaw = process.env.ALLOWED_EXTENSION_IDS?.trim();
          if (allowlistRaw) {
            const allowed = new Set(
              allowlistRaw
                .split(",")
                .map((s) => s.trim().toLowerCase())
                .filter((s) => /^[a-z0-9-]{8,64}$/.test(s)),
            );
            if (allowed.has(extId)) {
              cb(null, true);
              return;
            }
          }
        }
      } catch {
        // invalid origin
      }
      cb(null, false);
    },
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  });

  await app.register(multipart, {
    limits: {
      fileSize:
        Math.max(env.MAX_IMAGE_UPLOAD_MB, env.MAX_PDF_UPLOAD_MB) * 1024 * 1024 +
        1024,
    },
  });

  app.setErrorHandler(registerErrorHandler);

  let restorePending = false;

  app.addHook("onRequest", async (request, reply) => {
    if (
      restorePending &&
      request.url.startsWith("/api/v1/") &&
      !request.url.startsWith("/api/v1/backups/recovery-status") &&
      !request.url.startsWith("/api/v1/health") &&
      !request.url.startsWith("/api/v1/auth/")
    ) {
      return reply.status(503).send({
        error: {
          code: "RESTORE_PENDING",
          message:
            "Hệ thống đang chờ khởi động lại để hoàn tất khôi phục dữ liệu.",
        },
      });
    }
  });

  app.addHook("onRequest", async (request, reply) => {
    const hasPendingJournal =
      env.DATABASE_PATH !== ":memory:" &&
      fs.existsSync(path.join(env.DATA_DIR, ".restore-journal.json"));
    if (
      (appMaintenanceLock.getStatus().locked || hasPendingJournal) &&
      ["POST", "PUT", "PATCH", "DELETE"].includes(request.method.toUpperCase())
    ) {
      return reply.status(503).send({
        error: {
          code: "MAINTENANCE_IN_PROGRESS",
          message:
            "Hệ thống đang bảo trì (sao lưu/khôi phục), tạm thời không nhận thay đổi dữ liệu.",
        },
      });
    }
  });

  if (env.DATABASE_PATH !== ":memory:") {
    await new RestoreService().recoverPendingRestore({
      trustedDataDir: env.DATA_DIR,
      databasePath: env.DATABASE_PATH,
      mediaStorageDir: path.join(env.DATA_DIR, "media"),
      applyStagedRestore: true,
    });
  }

  const dbConn = await createSqliteConnection(
    env.DATABASE_PATH,
    env.SQLITE_BUSY_TIMEOUT_MS,
  );
  await applyAuthMigrations(dbConn.client);
  await applySourceMigrations(dbConn.client);
  await applyPropertyMigrations(dbConn.client);
  await applyDuplicateMigrations(dbConn.client);
  await applyCustomerMigrations(dbConn.client);
  await applyFollowUpMigrations(dbConn.client);
  await applyDealAndViewingMigrations(dbConn.client);
  await applyFinanceMigrations(dbConn.client);
  await applyMarketingMigrations(dbConn.client);
  await applyPropertyImageMigrations(dbConn.client);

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

  const sourceService = new SourceService(dbConn.db);
  const propertyService = new PropertyService(dbConn.db);
  const historyService = new HistoryService(dbConn.db);
  const nlSearchService = new NaturalLanguageSearchService(dbConn.db);
  const verificationService = new VerificationService(dbConn.db, options.clock);
  const mediaService = new MediaService(dbConn.db, {
    dataDir: env.DATA_DIR,
    maxImageMb: env.MAX_IMAGE_UPLOAD_MB,
    maxPdfMb: env.MAX_PDF_UPLOAD_MB,
  });

  // DEF-02: Recover any pending media deletion tasks on startup before accepting requests
  const recoveryResult = await mediaService.recoverPendingDeletions();
  if (recoveryResult.failed > 0) {
    app.log.warn(
      { recoveryResult },
      "Some pending media deletion recovery tasks failed during startup; tasks preserved for retry.",
    );
  }

  registerAuthRoutes(app, authService);
  registerSearchRoutes(app, authService);
  registerSourceRoutes(app, authService, sourceService);
  registerPropertyRoutes(app, authService, propertyService);
  registerNaturalLanguageSearchRoutes(app, authService, nlSearchService);
  registerHistoryRoutes(app, authService, historyService);
  registerVerificationRoutes(app, authService, verificationService);
  registerMediaRoutes(app, authService, mediaService);
  const propertyImageService = new PropertyImageService(dbConn.db);
  const imageFetchService = new ImageFetchService(dbConn.db);
  const thumbnailCacheService = new ThumbnailCacheService(
    dbConn.db,
    imageFetchService,
  );
  const imageRecoveryService = new ImageRecoveryService(dbConn.db);
  registerPropertyImageRoutes(
    app,
    authService,
    propertyImageService,
    thumbnailCacheService,
    imageRecoveryService,
  );
  const duplicateService = new DuplicateService(dbConn.db);
  const importService = new ImportService(
    dbConn.db,
    propertyService,
    duplicateService,
  );
  registerImportRoutes(app, authService, importService);
  registerDuplicateRoutes(app, authService, duplicateService);
  const collectionService = new CollectionService(
    dbConn.db,
    duplicateService,
    options.collectionFetchOptions,
    options.clock,
  );
  registerCollectionRoutes(app, collectionService, authService);
  const customerService = new CustomerService(dbConn.client);
  registerCustomerRoutes(app, authService, customerService);
  const followUpService = new FollowUpService(dbConn.client);
  registerFollowUpRoutes(app, authService, followUpService);
  const financeService = new FinanceService(dbConn, options.clock);
  const dashboardService = new DashboardService(dbConn.client, financeService);
  registerDashboardRoutes(app, authService, dashboardService);
  const shortlistService = new ShortlistService(dbConn.client);
  registerShortlistRoutes(app, authService, shortlistService);
  const dealService = new DealService(dbConn.db);
  registerDealRoutes(app, authService, dealService);
  const viewingService = new ViewingService(dbConn.db);
  registerViewingRoutes(app, authService, viewingService);
  registerFinanceRoutes(app, authService, financeService);
  const matchingService = new MatchingService(dbConn);
  registerMatchingRoutes(app, matchingService, authService);
  const marketingService = new MarketingService(dbConn);
  registerMarketingRoutes(
    app,
    marketingService,
    authService,
    propertyImageService,
  );
  registerBackupRoutes(app, authService, {
    client: dbConn.client,
    trustedDataDir: env.DATA_DIR,
    databasePath: env.DATABASE_PATH,
    mediaStorageDir: path.join(env.DATA_DIR, "media"),
    schemaVersion: "1",
    onRestorePrepared: () => {
      restorePending = true;
    },
    getRecoveryStatus: () => ({
      status: restorePending ? "RESTART_REQUIRED" : "IDLE",
    }),
  });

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
