import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { AuthError, type AuthService, type SafeUser } from "./auth.service.js";
import {
  buildClearSessionCookie,
  buildSessionCookie,
  parseCookieHeader,
  SESSION_COOKIE_NAME,
} from "./cookie.js";

declare module "fastify" {
  interface FastifyRequest {
    authUser?: SafeUser;
  }
}

const setupSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Tên đăng nhập phải có ít nhất 3 ký tự.")
    .max(64, "Tên đăng nhập tối đa 64 ký tự.")
    .regex(
      /^[a-zA-Z0-9._-]+$/,
      "Tên đăng nhập chỉ được chứa chữ, số, dấu chấm, gạch dưới hoặc gạch ngang.",
    ),
  password: z
    .string()
    .min(8, "Mật khẩu phải có ít nhất 8 ký tự.")
    .max(128, "Mật khẩu tối đa 128 ký tự."),
});

const loginSchema = z.object({
  username: z.string().trim().min(1, "Vui lòng nhập tên đăng nhập."),
  password: z.string().min(1, "Vui lòng nhập mật khẩu."),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Vui lòng nhập mật khẩu hiện tại."),
  newPassword: z
    .string()
    .min(8, "Mật khẩu mới phải có ít nhất 8 ký tự.")
    .max(128, "Mật khẩu mới tối đa 128 ký tự."),
});

function extractBearerToken(
  authHeader: string | undefined,
): { present: boolean; token: string | null } {
  if (authHeader === undefined) return { present: false, token: null };
  const trimmed = authHeader.trim();
  if (!trimmed.startsWith("Bearer ")) {
    return { present: true, token: null };
  }
  const token = trimmed.slice(7).trim();
  return { present: true, token: token.length > 0 ? token : null };
}

function isRegisteredExtensionOrigin(origin: string | undefined): boolean {
  if (!origin || !origin.trim()) return false;
  try {
    const parsed = new URL(origin);
    if (
      (parsed.protocol !== "chrome-extension:" &&
        parsed.protocol !== "moz-extension:") ||
      parsed.port ||
      (parsed.pathname && parsed.pathname !== "/")
    ) {
      return false;
    }
    const extId = parsed.hostname.toLowerCase();
    const allowlistRaw = process.env.ALLOWED_EXTENSION_IDS?.trim();
    if (!allowlistRaw) return false;
    const allowed = new Set(
      allowlistRaw
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter((s) => /^[a-z0-9-]{8,64}$/.test(s)),
    );
    return allowed.has(extId);
  } catch {
    return false;
  }
}

export function createRequireAuth(authService: AuthService) {
  return async function requireAuth(
    request: FastifyRequest,
    _reply: FastifyReply,
  ): Promise<void> {
    const bearer = extractBearerToken(request.headers.authorization);
    let token: string | undefined;
    if (bearer.present) {
      // Prevent auth confusion: if Authorization header is present but invalid/malformed, reject immediately
      if (!bearer.token) {
        throw new AuthError(
          "UNAUTHORIZED",
          401,
          "Token xác thực không hợp lệ. Vui lòng đăng nhập lại.",
        );
      }
      token = bearer.token;
    } else {
      const cookies = parseCookieHeader(request.headers.cookie);
      token = cookies[SESSION_COOKIE_NAME];
    }

    const user = await authService.validateSession(token);
    if (!user) {
      throw new AuthError(
        "UNAUTHORIZED",
        401,
        "Vui lòng đăng nhập để tiếp tục.",
      );
    }
    request.authUser = user;
  };
}

export function registerAuthRoutes(
  app: FastifyInstance,
  authService: AuthService,
): void {
  const requireAuth = createRequireAuth(authService);

  app.get("/api/v1/auth/status", async (request) => {
    const isInitialized = await authService.isInitialized();
    const cookies = parseCookieHeader(request.headers.cookie);
    const user = isInitialized
      ? await authService.validateSession(cookies[SESSION_COOKIE_NAME])
      : null;

    return {
      data: {
        isInitialized,
        authenticated: Boolean(user),
        user: user ?? undefined,
      },
    };
  });

  app.post("/api/v1/auth/setup", async (request, reply) => {
    const body = setupSchema.parse(request.body);
    const { user, token, maxAgeSeconds } = await authService.setupSingleUser(
      body.username,
      body.password,
    );
    reply.header("Set-Cookie", buildSessionCookie(token, maxAgeSeconds));
    return reply.status(201).send({ data: { user } });
  });

  app.post("/api/v1/auth/login", async (request, reply) => {
    const body = loginSchema.parse(request.body);
    const { user, token, maxAgeSeconds } = await authService.login(
      body.username,
      body.password,
    );
    reply.header("Set-Cookie", buildSessionCookie(token, maxAgeSeconds));
    return reply.status(200).send({ data: { user } });
  });

  app.post("/api/v1/auth/extension-login", async (request, reply) => {
    if (!isRegisteredExtensionOrigin(request.headers.origin)) {
      return reply.status(403).send({
        ok: false,
        error: {
          code: "FORBIDDEN_ORIGIN",
          message: "Extension ID chưa được đăng ký trong ALLOWED_EXTENSION_IDS.",
        },
      });
    }
    const body = loginSchema.parse(request.body);
    const { user, token, maxAgeSeconds } = await authService.login(
      body.username,
      body.password,
    );
    const expiresAt = new Date(Date.now() + maxAgeSeconds * 1000).toISOString();
    return reply.status(200).send({
      ok: true,
      data: { user, token, expiresAt },
    });
  });

  app.post("/api/v1/auth/logout", async (request, reply) => {
    const bearer = extractBearerToken(request.headers.authorization);
    const cookies = parseCookieHeader(request.headers.cookie);
    if (bearer.token) {
      await authService.logout(bearer.token);
    }
    if (cookies[SESSION_COOKIE_NAME]) {
      await authService.logout(cookies[SESSION_COOKIE_NAME]);
    }
    reply.header("Set-Cookie", buildClearSessionCookie());
    return reply.status(200).send({ data: { loggedOut: true } });
  });

  app.get("/api/v1/auth/me", { preHandler: [requireAuth] }, async (request) => {
    return { data: { user: request.authUser } };
  });

  app.put(
    "/api/v1/auth/password",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const body = changePasswordSchema.parse(request.body);
      const userId = request.authUser!.id;
      const { token, maxAgeSeconds } = await authService.changePassword(
        userId,
        body.currentPassword,
        body.newPassword,
      );
      reply.header("Set-Cookie", buildSessionCookie(token, maxAgeSeconds));
      return reply.status(200).send({ data: { updated: true } });
    },
  );
}
