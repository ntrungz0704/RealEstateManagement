import crypto from "node:crypto";
import { eq, lt } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import type * as schema from "../../core/db/schema.js";
import { authSessions, userAccounts } from "../../core/db/schema.js";
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from "./password.js";

export interface AuthConfig {
  sessionTimeoutHours: number;
  loginMaxAttempts: number;
  loginLockoutMinutes: number;
}

export interface SafeUser {
  id: string;
  username: string;
  lastLoginAt: string | null;
}

export type AuthErrorCode =
  | "ALREADY_INITIALIZED"
  | "NOT_INITIALIZED"
  | "INVALID_CREDENTIALS"
  | "ACCOUNT_LOCKED"
  | "UNAUTHORIZED";

export class AuthError extends Error {
  public readonly statusCode: number;
  public readonly code: AuthErrorCode;

  constructor(code: AuthErrorCode, statusCode: number, message: string) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
  }
}

export class AuthService {
  constructor(
    private readonly db: LibSQLDatabase<typeof schema>,
    private readonly config: AuthConfig,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async isInitialized(): Promise<boolean> {
    const rows = await this.db
      .select({ id: userAccounts.id })
      .from(userAccounts)
      .limit(1);
    return rows.length > 0;
  }

  async setupSingleUser(
    username: string,
    password: string,
  ): Promise<{ user: SafeUser; token: string; maxAgeSeconds: number }> {
    const initialized = await this.isInitialized();
    if (initialized) {
      throw new AuthError(
        "ALREADY_INITIALIZED",
        409,
        "Tài khoản quản lý đã được thiết lập. Hệ thống chỉ hỗ trợ một tài khoản duy nhất.",
      );
    }

    const nowIso = this.now().toISOString();
    const id = crypto.randomUUID();
    const passwordHash = await hashPassword(password);

    await this.db.insert(userAccounts).values({
      id,
      username,
      passwordHash,
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const { token, maxAgeSeconds } = await this.createSession(id);
    return {
      user: { id, username, lastLoginAt: nowIso },
      token,
      maxAgeSeconds,
    };
  }

  async login(
    username: string,
    password: string,
  ): Promise<{ user: SafeUser; token: string; maxAgeSeconds: number }> {
    const rows = await this.db.select().from(userAccounts).limit(1);
    const account = rows[0];
    if (!account) {
      throw new AuthError(
        "NOT_INITIALIZED",
        400,
        "Chưa có tài khoản quản lý. Vui lòng thiết lập tài khoản lần đầu.",
      );
    }

    const currentTime = this.now();
    if (account.lockedUntil) {
      const lockedUntilDate = new Date(account.lockedUntil);
      if (currentTime < lockedUntilDate) {
        const remainingMinutes = Math.max(
          1,
          Math.ceil(
            (lockedUntilDate.getTime() - currentTime.getTime()) / 60000,
          ),
        );
        throw new AuthError(
          "ACCOUNT_LOCKED",
          429,
          `Tài khoản đang tạm khóa do đăng nhập sai nhiều lần. Vui lòng thử lại sau ${remainingMinutes} phút.`,
        );
      }
      // Lockout expired: reset attempts before evaluating new attempt
      await this.db
        .update(userAccounts)
        .set({
          failedLoginAttempts: 0,
          lockedUntil: null,
          updatedAt: currentTime.toISOString(),
        })
        .where(eq(userAccounts.id, account.id));
      account.failedLoginAttempts = 0;
      account.lockedUntil = null;
    }

    const passwordMatches =
      account.username === username &&
      (await verifyPassword(password, account.passwordHash));

    if (!passwordMatches) {
      const nextAttempts = account.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= this.config.loginMaxAttempts;
      const lockedUntil = shouldLock
        ? new Date(
            currentTime.getTime() + this.config.loginLockoutMinutes * 60 * 1000,
          ).toISOString()
        : null;

      await this.db
        .update(userAccounts)
        .set({
          failedLoginAttempts: nextAttempts,
          lockedUntil,
          updatedAt: currentTime.toISOString(),
        })
        .where(eq(userAccounts.id, account.id));

      if (shouldLock) {
        throw new AuthError(
          "ACCOUNT_LOCKED",
          429,
          `Đăng nhập sai ${this.config.loginMaxAttempts} lần liên tiếp. Tài khoản tạm khóa ${this.config.loginLockoutMinutes} phút.`,
        );
      }

      throw new AuthError(
        "INVALID_CREDENTIALS",
        401,
        "Tên đăng nhập hoặc mật khẩu không chính xác.",
      );
    }

    const nowIso = currentTime.toISOString();
    await this.db
      .update(userAccounts)
      .set({
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: nowIso,
        updatedAt: nowIso,
      })
      .where(eq(userAccounts.id, account.id));

    const { token, maxAgeSeconds } = await this.createSession(account.id);
    return {
      user: { id: account.id, username: account.username, lastLoginAt: nowIso },
      token,
      maxAgeSeconds,
    };
  }

  async validateSession(token: string | undefined): Promise<SafeUser | null> {
    if (!token) return null;
    const tokenHash = hashSessionToken(token);
    const sessions = await this.db
      .select()
      .from(authSessions)
      .where(eq(authSessions.id, tokenHash))
      .limit(1);

    const session = sessions[0];
    if (!session) return null;

    const currentTime = this.now();
    if (currentTime >= new Date(session.expiresAt)) {
      await this.db.delete(authSessions).where(eq(authSessions.id, tokenHash));
      return null;
    }

    const users = await this.db
      .select({
        id: userAccounts.id,
        username: userAccounts.username,
        lastLoginAt: userAccounts.lastLoginAt,
      })
      .from(userAccounts)
      .where(eq(userAccounts.id, session.userId))
      .limit(1);

    return users[0] ?? null;
  }

  async logout(token: string | undefined): Promise<void> {
    if (!token) return;
    const tokenHash = hashSessionToken(token);
    await this.db.delete(authSessions).where(eq(authSessions.id, tokenHash));
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<{ token: string; maxAgeSeconds: number }> {
    const rows = await this.db
      .select()
      .from(userAccounts)
      .where(eq(userAccounts.id, userId))
      .limit(1);
    const account = rows[0];
    if (!account) {
      throw new AuthError("UNAUTHORIZED", 401, "Phiên đăng nhập không hợp lệ.");
    }

    const valid = await verifyPassword(currentPassword, account.passwordHash);
    if (!valid) {
      throw new AuthError(
        "INVALID_CREDENTIALS",
        401,
        "Mật khẩu hiện tại không chính xác.",
      );
    }

    const newHash = await hashPassword(newPassword);
    const nowIso = this.now().toISOString();

    await this.db
      .update(userAccounts)
      .set({ passwordHash: newHash, updatedAt: nowIso })
      .where(eq(userAccounts.id, userId));

    // Invalidate all existing sessions and issue a fresh session
    await this.db.delete(authSessions).where(eq(authSessions.userId, userId));
    return this.createSession(userId);
  }

  private async createSession(
    userId: string,
  ): Promise<{ token: string; maxAgeSeconds: number }> {
    const currentTime = this.now();
    // Opportunistic cleanup of expired sessions
    await this.db
      .delete(authSessions)
      .where(lt(authSessions.expiresAt, currentTime.toISOString()));

    const token = generateSessionToken();
    const tokenHash = hashSessionToken(token);
    const maxAgeSeconds = this.config.sessionTimeoutHours * 3600;
    const expiresAt = new Date(
      currentTime.getTime() + maxAgeSeconds * 1000,
    ).toISOString();

    await this.db.insert(authSessions).values({
      id: tokenHash,
      userId,
      expiresAt,
      createdAt: currentTime.toISOString(),
    });

    return { token, maxAgeSeconds };
  }
}
