import crypto from "node:crypto";
import type { Client } from "@libsql/client";
import { DEFAULT_PROPERTY_TYPES } from "../../modules/property/propertyTypeConfig.js";
import { VERIFICATION_GROUPS } from "../../modules/property/verificationConstants.js";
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

export async function applyPropertyMigrations(client: Client): Promise<void> {
  await client.execute(`
    CREATE TABLE IF NOT EXISTS property_type_configs (
      code TEXT PRIMARY KEY,
      category_group TEXT NOT NULL,
      display_name TEXT NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    )
  `);

  const nowIso = new Date().toISOString();
  for (const pt of DEFAULT_PROPERTY_TYPES) {
    await client.execute({
      sql: `
        INSERT OR IGNORE INTO property_type_configs (
          code, category_group, display_name, is_default, is_active, sort_order, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
      args: [
        pt.code,
        pt.categoryGroup,
        pt.displayName,
        pt.isDefault ? 1 : 0,
        pt.isActive ? 1 : 0,
        pt.sortOrder,
        nowIso,
      ],
    });
  }

  await client.execute(`
    CREATE TABLE IF NOT EXISTS properties (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      transaction_type TEXT NOT NULL DEFAULT 'SALE',
      property_type_code TEXT NOT NULL REFERENCES property_type_configs(code),
      price_vnd INTEGER,
      area_sqm REAL,
      availability_status TEXT NOT NULL DEFAULT 'NEWLY_COLLECTED',
      verification_status TEXT NOT NULL DEFAULT 'UNVERIFIED',
      source_id TEXT REFERENCES property_sources(id),
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    )
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_properties_deleted_at ON properties(deleted_at)
  `);
  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_properties_source_id ON properties(source_id)
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS property_locations (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL UNIQUE REFERENCES properties(id),
      province TEXT,
      district TEXT,
      ward TEXT,
      street TEXT,
      full_address TEXT,
      latitude REAL,
      longitude REAL
    )
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS property_features (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL REFERENCES properties(id),
      field_key TEXT NOT NULL,
      field_label TEXT NOT NULL,
      field_value TEXT,
      value_type TEXT NOT NULL DEFAULT 'TEXT'
    )
  `);
  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_property_features_property_id ON property_features(property_id)
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS property_media (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL REFERENCES properties(id),
      media_type TEXT NOT NULL DEFAULT 'IMAGE',
      category TEXT NOT NULL DEFAULT 'GENERAL',
      file_name TEXT NOT NULL,
      relative_file_path TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size_bytes INTEGER NOT NULL,
      checksum_sha256 TEXT NOT NULL,
      is_primary INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      uploaded_at TEXT NOT NULL
    )
  `);
  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_property_media_property_id ON property_media(property_id)
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS property_sequences (
      name TEXT PRIMARY KEY,
      next_val INTEGER NOT NULL DEFAULT 1
    )
  `);

  await client.execute(`
    INSERT OR IGNORE INTO property_sequences (name, next_val)
    VALUES (
      'BDS',
      COALESCE(
        (SELECT MAX(CAST(SUBSTR(code, 5) AS INTEGER)) FROM properties WHERE code LIKE 'BDS-%'),
        0
      ) + 1
    )
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS media_deletion_tasks (
      id TEXT PRIMARY KEY,
      media_id TEXT NOT NULL,
      property_id TEXT NOT NULL,
      relative_file_path TEXT NOT NULL DEFAULT '',
      staged_path TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'INTENT',
      last_error TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  const delTableInfo = await client.execute(
    `PRAGMA table_info(media_deletion_tasks)`,
  );
  if (!delTableInfo.rows.some((r) => String(r.name) === "relative_file_path")) {
    await client.execute(
      `ALTER TABLE media_deletion_tasks ADD COLUMN relative_file_path TEXT NOT NULL DEFAULT ''`,
    );
  }

  // PBI-005: PropertyVerification & minimal PropertyHistory tables
  await client.execute(`
    CREATE TABLE IF NOT EXISTS property_verifications (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL REFERENCES properties(id),
      verification_group TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'UNVERIFIED',
      note TEXT NOT NULL DEFAULT '',
      verified_at TEXT
    )
  `);

  await client.execute(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_property_verifications_unique_group
    ON property_verifications(property_id, verification_group)
  `);
  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_property_verifications_property_id
    ON property_verifications(property_id)
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS property_history (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL REFERENCES properties(id),
      field_name TEXT NOT NULL,
      old_value TEXT,
      new_value TEXT,
      change_reason TEXT,
      changed_at TEXT NOT NULL
    )
  `);
  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_property_history_property_id
    ON property_history(property_id)
  `);

  // PBI-007: Indexes for advanced search & filter
  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_properties_filter_dims
    ON properties(deleted_at, transaction_type, property_type_code, availability_status, verification_status)
  `);
  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_properties_price_area
    ON properties(price_vnd, area_sqm)
  `);
  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_property_locations_admin
    ON property_locations(province, district, ward)
  `);

  // PBI-008: FTS5 virtual table for full-text fallback search
  await client.execute(`
    CREATE VIRTUAL TABLE IF NOT EXISTS properties_fts USING fts5(
      property_id UNINDEXED,
      code,
      title,
      notes,
      full_address,
      district,
      province,
      tokenize = 'unicode61'
    )
  `);

  const missingFtsRows = await client.execute(`
    SELECT p.id, p.code, p.title, p.notes,
           COALESCE(l.full_address, '') AS full_address,
           COALESCE(l.district, '') AS district,
           COALESCE(l.province, '') AS province
    FROM properties p
    LEFT JOIN property_locations l ON l.property_id = p.id
    WHERE p.deleted_at IS NULL
      AND p.id NOT IN (SELECT property_id FROM properties_fts)
  `);

  for (const row of missingFtsRows.rows) {
    await client.execute({
      sql: `
        INSERT INTO properties_fts (
          property_id, code, title, notes, full_address, district, province
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
      args: [
        String(row.id),
        String(row.code),
        String(row.title),
        String(row.notes ?? ""),
        String(row.full_address ?? ""),
        String(row.district ?? ""),
        String(row.province ?? ""),
      ],
    });
  }

  // Idempotent backfill for existing properties lacking any of the 6 verification groups
  const existingProps = await client.execute(`SELECT id FROM properties`);
  for (const propRow of existingProps.rows) {
    const propertyId = String(propRow.id);
    for (const group of VERIFICATION_GROUPS) {
      await client.execute({
        sql: `
          INSERT OR IGNORE INTO property_verifications (
            id, property_id, verification_group, status, note, verified_at
          ) VALUES (?, ?, ?, 'UNVERIFIED', '', NULL)
        `,
        args: [crypto.randomUUID(), propertyId, group],
      });
    }
  }

  // PBI-009: CrawlJob, SourceRecord, CrawlResult tables
  await client.execute(`
    CREATE TABLE IF NOT EXISTS crawl_jobs (
      id TEXT PRIMARY KEY,
      source_id TEXT NOT NULL REFERENCES property_sources(id),
      job_type TEXT NOT NULL,
      status TEXT NOT NULL,
      file_name TEXT,
      total_items INTEGER NOT NULL DEFAULT 0,
      success_count INTEGER NOT NULL DEFAULT 0,
      auto_merged_count INTEGER NOT NULL DEFAULT 0,
      pending_duplicate_count INTEGER NOT NULL DEFAULT 0,
      error_count INTEGER NOT NULL DEFAULT 0,
      error_message TEXT,
      started_at TEXT NOT NULL,
      finished_at TEXT
    )
  `);
  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_crawl_jobs_source_id ON crawl_jobs(source_id)
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS source_records (
      id TEXT PRIMARY KEY,
      source_id TEXT NOT NULL REFERENCES property_sources(id),
      property_id TEXT REFERENCES properties(id),
      external_url TEXT,
      raw_payload TEXT NOT NULL,
      normalized_payload TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);
  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_source_records_source_id ON source_records(source_id)
  `);
  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_source_records_property_id ON source_records(property_id)
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS crawl_results (
      id TEXT PRIMARY KEY,
      crawl_job_id TEXT NOT NULL REFERENCES crawl_jobs(id),
      source_record_id TEXT REFERENCES source_records(id),
      row_number INTEGER NOT NULL,
      status TEXT NOT NULL,
      error_message TEXT,
      created_at TEXT NOT NULL
    )
  `);
  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_crawl_results_job_id ON crawl_results(crawl_job_id)
  `);
}

export async function applyCustomerMigrations(client: Client): Promise<void> {
  await client.execute(`
    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      phone TEXT,
      email TEXT,
      source_tag TEXT NOT NULL DEFAULT 'MANUAL',
      pipeline_stage TEXT NOT NULL DEFAULT 'NEW_LEAD',
      budget_min_vnd INTEGER,
      budget_max_vnd INTEGER,
      preferred_property_type TEXT,
      preferred_area_min_sqm REAL,
      preferred_area_max_sqm REAL,
      preferred_location TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    )
  `);

  await client.execute(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_phone_active
    ON customers(phone)
    WHERE deleted_at IS NULL AND phone IS NOT NULL
  `);

  await client.execute(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_email_active
    ON customers(email)
    WHERE deleted_at IS NULL AND email IS NOT NULL
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_customers_pipeline_stage
    ON customers(pipeline_stage)
    WHERE deleted_at IS NULL
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_customers_source_tag
    ON customers(source_tag)
    WHERE deleted_at IS NULL
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS customer_property_links (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL REFERENCES customers(id),
      property_id TEXT NOT NULL REFERENCES properties(id),
      status TEXT NOT NULL DEFAULT 'INTERESTED',
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  await client.execute(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_property_unique
    ON customer_property_links(customer_id, property_id)
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_customer_property_customer_id
    ON customer_property_links(customer_id)
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_customer_property_property_id
    ON customer_property_links(property_id)
  `);
}

export async function applyFollowUpMigrations(client: Client): Promise<void> {
  await client.execute(`
    CREATE TABLE IF NOT EXISTS customer_interactions (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL REFERENCES customers(id),
      property_id TEXT REFERENCES properties(id),
      type TEXT NOT NULL,
      content TEXT NOT NULL,
      occurred_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_interactions_customer_occurred
    ON customer_interactions(customer_id, occurred_at DESC)
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS viewing_appointments (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL REFERENCES customers(id),
      property_id TEXT NOT NULL REFERENCES properties(id),
      scheduled_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'SCHEDULED',
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_appointments_status_scheduled
    ON viewing_appointments(status, scheduled_at ASC)
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_appointments_customer
    ON viewing_appointments(customer_id)
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_appointments_property
    ON viewing_appointments(property_id)
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS crm_tasks (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL REFERENCES customers(id),
      property_id TEXT REFERENCES properties(id),
      title TEXT NOT NULL,
      description TEXT,
      due_at TEXT,
      status TEXT NOT NULL DEFAULT 'OPEN',
      priority TEXT NOT NULL DEFAULT 'MEDIUM',
      completed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_tasks_status_due
    ON crm_tasks(status, due_at ASC)
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_tasks_customer
    ON crm_tasks(customer_id)
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS shortlist_items (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL UNIQUE REFERENCES properties(id) ON DELETE RESTRICT,
      note TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_shortlist_items_created_at
    ON shortlist_items(created_at DESC, id ASC)
  `);
}

/**
 * Applies WP-11B Phase 1 tables (deals, deal_history, property_viewings),
 * indexes, constraints, and DEAL sequence seed idempotently.
 * Note: Sequential DDL is idempotent via IF NOT EXISTS / INSERT OR IGNORE,
 * not wrapped in an atomic down-migration framework.
 */
export async function applyDealAndViewingMigrations(
  client: Client,
): Promise<void> {
  await client.execute(`
    CREATE TABLE IF NOT EXISTS deals (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
      primary_customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
      co_buyer_notes TEXT,
      transaction_type TEXT NOT NULL DEFAULT 'SALE'
        CHECK (transaction_type IN ('SALE', 'RENT')),
      status TEXT NOT NULL DEFAULT 'NEGOTIATING'
        CHECK (status IN ('NEGOTIATING', 'DEPOSIT', 'CONTRACTED', 'COMPLETED', 'CANCELLED', 'LOST')),
      asking_price_vnd INTEGER
        CHECK (asking_price_vnd IS NULL OR asking_price_vnd >= 0),
      agreed_price_vnd INTEGER
        CHECK (agreed_price_vnd IS NULL OR agreed_price_vnd >= 0),
      deposit_amount_vnd INTEGER
        CHECK (deposit_amount_vnd IS NULL OR deposit_amount_vnd >= 0),
      deposit_date TEXT,
      contract_date TEXT,
      opened_at TEXT NOT NULL,
      completed_at TEXT,
      closed_at TEXT,
      failure_reason TEXT,
      failure_note TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    )
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_deals_property
    ON deals(property_id)
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_deals_customer
    ON deals(primary_customer_id)
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_deals_status
    ON deals(status)
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_deals_deleted_at
    ON deals(deleted_at)
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS deal_history (
      id TEXT PRIMARY KEY,
      deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE RESTRICT,
      field_name TEXT NOT NULL,
      old_value TEXT,
      new_value TEXT,
      change_reason TEXT,
      changed_at TEXT NOT NULL
    )
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_deal_history_deal_id
    ON deal_history(deal_id, changed_at DESC, id DESC)
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS property_viewings (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
      property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
      appointment_id TEXT REFERENCES viewing_appointments(id) ON DELETE SET NULL,
      deal_id TEXT REFERENCES deals(id) ON DELETE SET NULL,
      viewed_at TEXT NOT NULL,
      guide_name TEXT,
      outcome TEXT NOT NULL DEFAULT 'CONSIDERING'
        CHECK (outcome IN ('INTERESTED', 'CONSIDERING', 'OFFERED', 'NOT_SUITABLE')),
      interest_level INTEGER
        CHECK (interest_level IS NULL OR (interest_level >= 1 AND interest_level <= 5)),
      offered_price_vnd INTEGER
        CHECK (offered_price_vnd IS NULL OR offered_price_vnd >= 0),
      customer_feedback TEXT,
      rejection_reason TEXT,
      next_action_note TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    )
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_viewings_property
    ON property_viewings(property_id)
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_viewings_customer
    ON property_viewings(customer_id)
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_viewings_appointment
    ON property_viewings(appointment_id)
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_viewings_deal
    ON property_viewings(deal_id)
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_viewings_viewed_at
    ON property_viewings(viewed_at DESC, id DESC)
  `);

  await client.execute(`
    INSERT OR IGNORE INTO property_sequences (name, next_val)
    VALUES ('DEAL', 1)
  `);
}

/**
 * Applies WP-11C Commission, Commission Receipts & Brokerage Financial Cashflow tables idempotently.
 * Enforces OD-11A-03 (split_out_vnd + commission_receipts), OD-11A-04 (deposit excluded from cashflow),
 * OD-11A-05 (nullable deal_id / property_id), and anti double-counting via UNIQUE commission_receipt_id.
 */
export async function applyFinanceMigrations(client: Client): Promise<void> {
  await client.execute(`
    CREATE TABLE IF NOT EXISTS deal_commissions (
      id TEXT PRIMARY KEY,
      deal_id TEXT NOT NULL UNIQUE REFERENCES deals(id) ON DELETE RESTRICT,
      calc_mode TEXT NOT NULL DEFAULT 'PERCENT' CHECK (calc_mode IN ('PERCENT', 'FIXED')),
      rate_bps INTEGER CHECK (rate_bps IS NULL OR (rate_bps >= 0 AND rate_bps <= 10000)),
      fixed_amount_vnd INTEGER CHECK (fixed_amount_vnd IS NULL OR fixed_amount_vnd >= 0),
      expected_gross_vnd INTEGER NOT NULL CHECK (expected_gross_vnd >= 0),
      split_out_vnd INTEGER NOT NULL DEFAULT 0 CHECK (split_out_vnd >= 0),
      expected_net_vnd INTEGER NOT NULL CHECK (expected_net_vnd >= 0),
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS commission_receipts (
      id TEXT PRIMARY KEY,
      deal_commission_id TEXT NOT NULL REFERENCES deal_commissions(id) ON DELETE RESTRICT,
      deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE RESTRICT,
      amount_vnd INTEGER NOT NULL CHECK (amount_vnd > 0),
      received_at TEXT NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'BANK_TRANSFER' CHECK (payment_method IN ('CASH', 'BANK_TRANSFER', 'OTHER')),
      payer_name TEXT,
      reference_code TEXT,
      idempotency_key TEXT UNIQUE,
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'VOIDED')),
      voided_at TEXT,
      void_reason TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_commission_receipts_deal
    ON commission_receipts(deal_id, received_at DESC)
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_commission_receipts_commission
    ON commission_receipts(deal_commission_id)
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS financial_transactions (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL CHECK (type IN ('INCOME', 'EXPENSE')),
      category TEXT NOT NULL CHECK (category IN (
        'COMMISSION', 'MARKETING', 'VIEWING_COST', 'REFERRAL_SPLIT',
        'OFFICE', 'OTHER_INCOME', 'OTHER_EXPENSE'
      )),
      amount_vnd INTEGER NOT NULL CHECK (amount_vnd > 0),
      occurred_at TEXT NOT NULL,
      deal_id TEXT REFERENCES deals(id) ON DELETE SET NULL,
      property_id TEXT REFERENCES properties(id) ON DELETE SET NULL,
      commission_receipt_id TEXT UNIQUE REFERENCES commission_receipts(id) ON DELETE RESTRICT,
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVERSED')),
      payment_method TEXT NOT NULL DEFAULT 'BANK_TRANSFER' CHECK (payment_method IN ('CASH', 'BANK_TRANSFER', 'OTHER')),
      description TEXT NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_fin_tx_occurred
    ON financial_transactions(occurred_at DESC, id DESC)
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_fin_tx_type_category
    ON financial_transactions(type, category)
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_fin_tx_deal
    ON financial_transactions(deal_id)
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS commission_allocations (
      id TEXT PRIMARY KEY,
      deal_commission_id TEXT NOT NULL REFERENCES deal_commissions(id) ON DELETE RESTRICT,
      deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE RESTRICT,
      participant_name TEXT NOT NULL,
      participant_role TEXT NOT NULL DEFAULT 'BROKER' CHECK (participant_role IN ('BROKER', 'CO_BROKER', 'REFERRAL', 'OTHER')),
      share_bps INTEGER CHECK (share_bps IS NULL OR (share_bps >= 0 AND share_bps <= 10000)),
      allocated_vnd INTEGER NOT NULL CHECK (allocated_vnd >= 0),
      settled_vnd INTEGER NOT NULL DEFAULT 0 CHECK (settled_vnd >= 0 AND settled_vnd <= allocated_vnd),
      settlement_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (settlement_status IN ('PENDING', 'PARTIAL', 'SETTLED', 'VOID')),
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_comm_alloc_deal
    ON commission_allocations(deal_id)
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS automation_events (
      id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      aggregate_type TEXT NOT NULL,
      aggregate_id TEXT NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PROCESSED', 'FAILED', 'DEAD_LETTER')),
      attempt_count INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 3,
      last_error TEXT,
      created_at TEXT NOT NULL,
      processed_at TEXT
    )
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_auto_events_status
    ON automation_events(status, created_at ASC)
  `);

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_fin_tx_property
    ON financial_transactions(property_id)
  `);

  // Additive backward-compatible column guards for legacy databases created before WP-11C hardening
  const ensureColumns = async (
    table: string,
    cols: Array<{ name: string; def: string }>,
  ) => {
    const info = await client.execute(`PRAGMA table_info(${table})`);
    const existing = new Set(info.rows.map((r) => String(r.name ?? r[1] ?? "")));
    for (const c of cols) {
      if (!existing.has(c.name)) {
        await client.execute(`ALTER TABLE ${table} ADD COLUMN ${c.name} ${c.def}`);
      }
    }
  };

  await ensureColumns("deal_commissions", [
    { name: "rate_bps", def: "INTEGER" },
  ]);
  await ensureColumns("commission_receipts", [
    { name: "idempotency_key", def: "TEXT" },
    { name: "status", def: "TEXT NOT NULL DEFAULT 'ACTIVE'" },
    { name: "voided_at", def: "TEXT" },
    { name: "void_reason", def: "TEXT" },
  ]);
  await ensureColumns("financial_transactions", [
    { name: "status", def: "TEXT NOT NULL DEFAULT 'ACTIVE'" },
  ]);
}

export async function applyMarketingMigrations(client: Client): Promise<void> {
  await client.execute(`
    CREATE TABLE IF NOT EXISTS marketing_drafts (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
      platform TEXT NOT NULL CHECK (platform IN ('FACEBOOK_GROUPS', 'TIKTOK', 'ZALO', 'CHOTOT', 'BATDONGSAN')),
      marketing_purpose TEXT NOT NULL DEFAULT 'OWNER_OCCUPIER',
      target_audience TEXT NOT NULL DEFAULT 'OWNER_OCCUPIER_BUYER',
      customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
      headline TEXT NOT NULL,
      body TEXT NOT NULL,
      caption TEXT,
      hashtags TEXT,
      cta TEXT,
      original_generated_json TEXT,
      status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'READY', 'ARCHIVED')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  // Backward-compatible additive columns for existing databases
  const info = await client.execute(`PRAGMA table_info(marketing_drafts)`);
  const existingCols = new Set(info.rows.map((r) => String(r.name ?? "")));
  if (!existingCols.has("marketing_purpose")) {
    await client.execute(
      `ALTER TABLE marketing_drafts ADD COLUMN marketing_purpose TEXT NOT NULL DEFAULT 'OWNER_OCCUPIER'`,
    );
  }
  if (!existingCols.has("target_audience")) {
    await client.execute(
      `ALTER TABLE marketing_drafts ADD COLUMN target_audience TEXT NOT NULL DEFAULT 'OWNER_OCCUPIER_BUYER'`,
    );
  }
  if (!existingCols.has("customer_id")) {
    await client.execute(
      `ALTER TABLE marketing_drafts ADD COLUMN customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL`,
    );
  }

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_marketing_drafts_property_platform
    ON marketing_drafts(property_id, platform, updated_at DESC)
  `);
}

/**
 * WP-IMAGE-01A: Additive, idempotent migration for property_images.
 * Preserves property_media & media_deletion_tasks completely untouched.
 */
export async function applyPropertyImageMigrations(client: Client): Promise<void> {
  await client.execute(`
    CREATE TABLE IF NOT EXISTS property_images (
      id TEXT PRIMARY KEY,
      property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
      source_id TEXT REFERENCES property_sources(id) ON DELETE SET NULL,
      source_record_id TEXT REFERENCES source_records(id) ON DELETE SET NULL,
      local_media_id TEXT REFERENCES property_media(id) ON DELETE SET NULL,
      origin_type TEXT NOT NULL DEFAULT 'EXTERNAL_DISCOVERED'
        CHECK (origin_type IN ('USER_UPLOADED', 'OWNER_PROVIDED', 'EXTERNAL_DISCOVERED', 'PARTNER_FEED')),
      original_url TEXT,
      normalized_url TEXT,
      local_asset_path TEXT,
      cache_thumb_path TEXT,
      display_order INTEGER NOT NULL DEFAULT 0,
      is_primary INTEGER NOT NULL DEFAULT 0,
      image_role TEXT NOT NULL DEFAULT 'GENERAL'
        CHECK (image_role IN ('EXTERIOR', 'INTERIOR', 'FLOORPLAN', 'LEGAL_DOC', 'GENERAL')),
      mime_type TEXT,
      width INTEGER,
      height INTEGER,
      file_size_bytes INTEGER,
      content_hash_sha256 TEXT,
      status TEXT NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'BROKEN', 'EXPIRED', 'BLOCKED', 'REMOVED')),
      source_listing_url TEXT,
      discovered_at TEXT NOT NULL,
      extraction_method TEXT NOT NULL DEFAULT 'SINGLE_URL_SCAN',
      authorization_status TEXT NOT NULL DEFAULT 'PERMISSION_REQUIRED'
        CHECK (authorization_status IN ('VERIFIED_ALLOWED', 'ALLOWED_WITH_CONDITIONS', 'PERMISSION_REQUIRED', 'NOT_ALLOWED', 'UNKNOWN')),
      display_permission TEXT NOT NULL DEFAULT 'PERMISSION_REQUIRED'
        CHECK (display_permission IN ('VERIFIED_ALLOWED', 'ALLOWED_WITH_CONDITIONS', 'PERMISSION_REQUIRED', 'NOT_ALLOWED', 'UNKNOWN')),
      cache_permission TEXT NOT NULL DEFAULT 'PERMISSION_REQUIRED'
        CHECK (cache_permission IN ('VERIFIED_ALLOWED', 'ALLOWED_WITH_CONDITIONS', 'PERMISSION_REQUIRED', 'NOT_ALLOWED', 'UNKNOWN')),
      retention_permission TEXT NOT NULL DEFAULT 'NOT_ALLOWED'
        CHECK (retention_permission IN ('VERIFIED_ALLOWED', 'ALLOWED_WITH_CONDITIONS', 'PERMISSION_REQUIRED', 'NOT_ALLOWED', 'UNKNOWN')),
      commercial_reuse_permission TEXT NOT NULL DEFAULT 'NOT_ALLOWED'
        CHECK (commercial_reuse_permission IN ('VERIFIED_ALLOWED', 'ALLOWED_WITH_CONDITIONS', 'PERMISSION_REQUIRED', 'NOT_ALLOWED', 'UNKNOWN')),
      permission_conditions_json TEXT,
      permission_evidence TEXT,
      permission_recorded_by TEXT,
      permission_recorded_at TEXT,
      permission_expires_at TEXT,
      last_fetch_status TEXT NOT NULL DEFAULT 'NEVER'
        CHECK (last_fetch_status IN ('NEVER', 'SUCCESS', 'FAILED', 'BLOCKED')),
      last_fetch_error TEXT,
      attribution_text TEXT,
      last_checked_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  // WP-IMAGE-01C: Backward-compatible additive columns for existing property_images tables
  const imgInfo = await client.execute(`PRAGMA table_info(property_images)`);
  const existingImgCols = new Set(imgInfo.rows.map((r) => String(r.name ?? "")));
  const additiveCols: Array<[string, string]> = [
    [
      "commercial_reuse_permission",
      `ALTER TABLE property_images ADD COLUMN commercial_reuse_permission TEXT NOT NULL DEFAULT 'NOT_ALLOWED'`,
    ],
    [
      "permission_conditions_json",
      `ALTER TABLE property_images ADD COLUMN permission_conditions_json TEXT`,
    ],
    [
      "permission_evidence",
      `ALTER TABLE property_images ADD COLUMN permission_evidence TEXT`,
    ],
    [
      "permission_recorded_by",
      `ALTER TABLE property_images ADD COLUMN permission_recorded_by TEXT`,
    ],
    [
      "permission_recorded_at",
      `ALTER TABLE property_images ADD COLUMN permission_recorded_at TEXT`,
    ],
    [
      "permission_expires_at",
      `ALTER TABLE property_images ADD COLUMN permission_expires_at TEXT`,
    ],
    [
      "last_fetch_status",
      `ALTER TABLE property_images ADD COLUMN last_fetch_status TEXT NOT NULL DEFAULT 'NEVER'`,
    ],
    [
      "last_fetch_error",
      `ALTER TABLE property_images ADD COLUMN last_fetch_error TEXT`,
    ],
  ];
  for (const [col, ddl] of additiveCols) {
    if (!existingImgCols.has(col)) {
      await client.execute(ddl);
    }
  }

  await client.execute(`
    CREATE INDEX IF NOT EXISTS idx_property_images_property_order
    ON property_images(property_id, display_order ASC, created_at ASC)
  `);

  await client.execute(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_property_images_property_url_unique
    ON property_images(property_id, normalized_url)
    WHERE normalized_url IS NOT NULL AND status != 'REMOVED'
  `);
}
