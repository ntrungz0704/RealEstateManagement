import type { Client } from "@libsql/client";

/**
 * Applies PBI-001 authentication tables and DB-level single-user invariant idempotently.
 * Safe to run on clean, existing Wave 0, and existing PBI-001 databases (containing 0 or 1 user).
 */
export async function applyAuthMigrations(client: Client): Promise<void> {
  await client.execute(`
    CREATE TABLE IF NOT EXISTS user_accounts (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      failed_login_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT,
      last_login_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  // R-01: Database-level single-user invariant (at most 1 row can exist in user_accounts)
  await client.execute(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_user_accounts_single_row ON user_accounts((1))
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS auth_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES user_accounts(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    )
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_auth_sessions_user_id ON auth_sessions(user_id)
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires_at ON auth_sessions(expires_at)
  `);
}
