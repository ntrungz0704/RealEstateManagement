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

export function createRequireAuth(authService: AuthService) {
  return async function requireAuth(
    request: FastifyRequest,
    _reply: FastifyReply,
  ): Promise<void> {
    const cookies = parseCookieHeader(request.headers.cookie);
    const token = cookies[SESSION_COOKIE_NAME];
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

  app.post("/api/v1/auth/logout", async (request, reply) => {
    const cookies = parseCookieHeader(request.headers.cookie);
    await authService.logout(cookies[SESSION_COOKIE_NAME]);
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
