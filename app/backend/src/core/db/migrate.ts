import type { Client } from "@libsql/client";

/**
 * Applies PBI-001 authentication tables and DB-level single-user invariant idempotently.
 * Safe to run on clean, existing Wave 0, and existing PBI-001 databases (containing 0 or 1 user).
 *
 * Migration Safety: If an older database already contains >1 row in user_accounts,
 * this migration fails explicitly WITHOUT deleting or choosing any account automatically.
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

  const countRes = await client.execute(
    "SELECT COUNT(*) AS cnt FROM user_accounts",
  );
  const accountCount = Number(countRes.rows[0]?.cnt ?? 0);
  if (accountCount > 1) {
    throw new Error(
      `Migration aborted: user_accounts contains ${accountCount} rows, violating the single-user invariant. ` +
        `No data was deleted. Please back up the SQLite file, manually inspect user_accounts, ` +
        `remove unintended duplicate rows so at most 1 account remains, and re-run startup.`,
    );
  }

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

/**
 * Applies PBI-003 Source Profile table idempotently.
 * Safe to run on clean, Wave 0, and PBI-001/002 databases.
 */
export async function applySourceMigrations(client: Client): Promise<void> {
  await client.execute(`
    CREATE TABLE IF NOT EXISTS property_sources (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      source_type TEXT NOT NULL DEFAULT 'MANUAL',
      trust_score INTEGER NOT NULL DEFAULT 3,
      is_active INTEGER NOT NULL DEFAULT 1,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    )
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_property_sources_deleted_at ON property_sources(deleted_at)
  `);

  // DEF-PBI003-01: DB-level case-insensitive & trimmed unique name among non-deleted sources
  await client.execute(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_property_sources_unique_active_name
    ON property_sources(LOWER(TRIM(name)))
    WHERE deleted_at IS NULL
  `);
}
