import type { Client } from "@libsql/client";
import { normalizeSourceName } from "../../modules/source/sourceNormalization.js";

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
      normalized_name TEXT,
      source_type TEXT NOT NULL DEFAULT 'MANUAL',
      trust_score INTEGER NOT NULL DEFAULT 3,
      is_active INTEGER NOT NULL DEFAULT 1,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    )
  `);

  // DEF-02: Preflight collision detection on active records BEFORE any schema alteration or row updates
  const preflightRows = await client.execute(
    `SELECT id, name, deleted_at FROM property_sources`,
  );
  const activeByNormalized = new Map<
    string,
    Array<{ id: string; name: string }>
  >();

  for (const row of preflightRows.rows) {
    if (row.deleted_at === null || row.deleted_at === undefined) {
      const id = String(row.id);
      const name = String(row.name);
      const computed = normalizeSourceName(name);
      const group = activeByNormalized.get(computed) ?? [];
      group.push({ id, name });
      activeByNormalized.set(computed, group);
    }
  }

  const collisions: string[] = [];
  for (const [norm, group] of activeByNormalized.entries()) {
    if (group.length > 1) {
      const details = group.map((g) => `${g.id} ("${g.name}")`).join(", ");
      collisions.push(`"${norm}" -> [${details}]`);
    }
  }
  if (collisions.length > 0) {
    throw new Error(
      `Cannot create unique index idx_property_sources_unique_active_name: active source name collisions detected after Unicode normalization: ${collisions.join("; ")}`,
    );
  }

  const tableInfo = await client.execute(`PRAGMA table_info(property_sources)`);
  const hasNormalizedName = tableInfo.rows.some(
    (row) => String(row.name) === "normalized_name",
  );
  if (!hasNormalizedName) {
    await client.execute(
      `ALTER TABLE property_sources ADD COLUMN normalized_name TEXT`,
    );
  }

  // Backfill normalized_name for existing rows using canonical Unicode-aware normalization
  const existingRows = await client.execute(
    `SELECT id, name, normalized_name FROM property_sources`,
  );

  for (const row of existingRows.rows) {
    const id = String(row.id);
    const name = String(row.name);
    const computed = normalizeSourceName(name);
    const current =
      row.normalized_name === null || row.normalized_name === undefined
        ? null
        : String(row.normalized_name);

    if (current !== computed) {
      await client.execute({
        sql: `UPDATE property_sources SET normalized_name = ? WHERE id = ?`,
        args: [computed, id],
      });
    }
  }

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_property_sources_deleted_at ON property_sources(deleted_at)
  `);

  const existingIndex = await client.execute(
    `SELECT sql FROM sqlite_master WHERE type = 'index' AND name = 'idx_property_sources_unique_active_name'`,
  );
  if (existingIndex.rows.length > 0) {
    const indexSql = String(existingIndex.rows[0]?.sql ?? "");
    if (!indexSql.includes("normalized_name")) {
      await client.execute(
        `DROP INDEX IF EXISTS idx_property_sources_unique_active_name`,
      );
    }
  }

  // DEF-PBI003-03: DB-level Unicode case-insensitive unique name among non-deleted sources
  await client.execute(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_property_sources_unique_active_name
    ON property_sources(normalized_name)
    WHERE deleted_at IS NULL
  `);
}
