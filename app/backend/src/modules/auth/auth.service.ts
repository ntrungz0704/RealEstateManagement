import crypto from "node:crypto";
import type { Client } from "@libsql/client";
import { eq, lt } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import type * as schema from "../../core/db/schema.js";
import { authSessions, userAccounts } from "../../core/db/schema.js";
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  needsRehash,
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

function isUniqueConstraintError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes("UNIQUE constraint failed") ||
    msg.includes("SQLITE_CONSTRAINT")
  );
}

export interface AuthCryptoDeps {
  verifyPassword: (plaintext: string, storedHash: string) => Promise<boolean>;
  hashPassword: (plaintext: string) => Promise<string>;
}

export class AuthService {
  private readonly cryptoDeps: AuthCryptoDeps;

  constructor(
    private readonly db: LibSQLDatabase<typeof schema>,
    private readonly client: Client,
    private readonly config: AuthConfig,
    private readonly now: () => Date = () => new Date(),
    cryptoDeps?: Partial<AuthCryptoDeps>,
  ) {
    this.cryptoDeps = {
      verifyPassword: cryptoDeps?.verifyPassword ?? verifyPassword,
      hashPassword: cryptoDeps?.hashPassword ?? hashPassword,
    };
  }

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
    const nowIso = this.now().toISOString();
    const id = crypto.randomUUID();
    const passwordHash = await this.cryptoDeps.hashPassword(password);

    // R-01: Rely on DB-level unique index idx_user_accounts_single_row for atomic concurrency safety
    try {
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
    } catch (err: unknown) {
      if (isUniqueConstraintError(err)) {
        throw new AuthError(
          "ALREADY_INITIALIZED",
          409,
          "Tài khoản quản lý đã được thiết lập. Hệ thống chỉ hỗ trợ một tài khoản duy nhất.",
        );
      }
      throw err;
    }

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
    const nowIso = currentTime.toISOString();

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
      // Atomically clear expired lockout
      await this.client.execute({
        sql: `UPDATE user_accounts
              SET failed_login_attempts = 0, locked_until = NULL, updated_at = ?
              WHERE id = ? AND locked_until IS NOT NULL AND locked_until <= ?`,
        args: [nowIso, account.id, nowIso],
      });
    }

    // R-04: Single-user app — always verify against the single stored account.passwordHash
    // and discard the result if username does not match.
    const usernameMatches = account.username === username;
    const verified = await this.cryptoDeps.verifyPassword(
      password,
      account.passwordHash,
    );

    // Unknown username: never mutate account state (failed_login_attempts, locked_until, updated_at)
    // and never create a session, even if the password happened to match.
    if (!usernameMatches) {
      throw new AuthError(
        "INVALID_CREDENTIALS",
        401,
        "Tên đăng nhập hoặc mật khẩu không chính xác.",
      );
    }

    if (!verified) {
      // R-02: Atomic SQL increment & conditional lockout
      const lockoutTargetIso = new Date(
        currentTime.getTime() + this.config.loginLockoutMinutes * 60 * 1000,
      ).toISOString();

      const updateRes = await this.client.execute({
        sql: `UPDATE user_accounts
              SET failed_login_attempts = failed_login_attempts + 1,
                  locked_until = CASE
                    WHEN failed_login_attempts + 1 >= ? THEN COALESCE(locked_until, ?)
                    ELSE locked_until
                  END,
                  updated_at = ?
              WHERE id = ? AND (locked_until IS NULL OR locked_until <= ?)
              RETURNING failed_login_attempts, locked_until`,
        args: [
          this.config.loginMaxAttempts,
          lockoutTargetIso,
          nowIso,
          account.id,
          nowIso,
        ],
      });

      const updated = updateRes.rows[0];
      if (!updated || updated.locked_until !== null) {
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

    // R-02: Atomically reset failures only if account is NOT currently locked (guards mixed concurrency)
    const rehashRequired = needsRehash(account.passwordHash);
    const updatedHash = rehashRequired
      ? await hashPassword(password)
      : account.passwordHash;

    const successRes = await this.client.execute({
      sql: `UPDATE user_accounts
            SET failed_login_attempts = 0,
                locked_until = NULL,
                last_login_at = ?,
                password_hash = ?,
                updated_at = ?
            WHERE id = ? AND (locked_until IS NULL OR locked_until <= ?)`,
      args: [nowIso, updatedHash, nowIso, account.id, nowIso],
    });

    if (successRes.rowsAffected === 0) {
      throw new AuthError(
        "ACCOUNT_LOCKED",
        429,
        `Tài khoản đang tạm khóa do đăng nhập sai nhiều lần. Vui lòng thử lại sau.`,
      );
    }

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

    const valid = await this.cryptoDeps.verifyPassword(
      currentPassword,
      account.passwordHash,
    );
    if (!valid) {
      throw new AuthError(
        "INVALID_CREDENTIALS",
        401,
        "Mật khẩu hiện tại không chính xác.",
      );
    }

    const newHash = await this.cryptoDeps.hashPassword(newPassword);
    const currentTime = this.now();
    const nowIso = currentTime.toISOString();
    const token = generateSessionToken();
    const tokenHash = hashSessionToken(token);
    const maxAgeSeconds = this.config.sessionTimeoutHours * 3600;
    const expiresAt = new Date(
      currentTime.getTime() + maxAgeSeconds * 1000,
    ).toISOString();

    // Transactional password update + old-session invalidation + new-session creation
    await this.client.batch(
      [
        {
          sql: "UPDATE user_accounts SET password_hash = ?, updated_at = ? WHERE id = ?",
          args: [newHash, nowIso, userId],
        },
        {
          sql: "DELETE FROM auth_sessions WHERE user_id = ?",
          args: [userId],
        },
        {
          sql: "INSERT INTO auth_sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
          args: [tokenHash, userId, expiresAt, nowIso],
        },
      ],
      "write",
    );

    return { token, maxAgeSeconds };
  }

  private async createSession(
    userId: string,
  ): Promise<{ token: string; maxAgeSeconds: number }> {
    const currentTime = this.now();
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
