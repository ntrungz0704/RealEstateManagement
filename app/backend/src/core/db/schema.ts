import {
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const userAccounts = sqliteTable("user_accounts", {
  id: text("id").primaryKey(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  failedLoginAttempts: integer("failed_login_attempts").notNull().default(0),
  lockedUntil: text("locked_until"),
  lastLoginAt: text("last_login_at"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const authSessions = sqliteTable("auth_sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => userAccounts.id, { onDelete: "cascade" }),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull(),
});

export const propertySources = sqliteTable("property_sources", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  normalizedName: text("normalized_name"),
  sourceType: text("source_type").notNull().default("MANUAL"),
  trustScore: integer("trust_score").notNull().default(3),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  notes: text("notes").notNull().default(""),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  deletedAt: text("deleted_at"),
});

export type UserAccountRow = typeof userAccounts.$inferSelect;
export type AuthSessionRow = typeof authSessions.$inferSelect;
export type PropertySourceRow = typeof propertySources.$inferSelect;

export const propertyTypeConfigs = sqliteTable("property_type_configs", {
  code: text("code").primaryKey(),
  categoryGroup: text("category_group").notNull(),
  displayName: text("display_name").notNull(),
  isDefault: integer("is_default", { mode: "boolean" })
    .notNull()
    .default(false),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: text("created_at").notNull(),
});

export const properties = sqliteTable("properties", {
  id: text("id").primaryKey(),
  code: text("code").notNull().unique(),
  title: text("title").notNull(),
  transactionType: text("transaction_type").notNull().default("SALE"),
  propertyTypeCode: text("property_type_code")
    .notNull()
    .references(() => propertyTypeConfigs.code),
  priceVnd: integer("price_vnd"),
  areaSqm: real("area_sqm"),
  availabilityStatus: text("availability_status")
    .notNull()
    .default("NEWLY_COLLECTED"),
  verificationStatus: text("verification_status")
    .notNull()
    .default("UNVERIFIED"),
  sourceId: text("source_id").references(() => propertySources.id),
  notes: text("notes").notNull().default(""),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  deletedAt: text("deleted_at"),
});

export const propertyLocations = sqliteTable("property_locations", {
  id: text("id").primaryKey(),
  propertyId: text("property_id")
    .notNull()
    .unique()
    .references(() => properties.id),
  province: text("province"),
  district: text("district"),
  ward: text("ward"),
  street: text("street"),
  fullAddress: text("full_address"),
  latitude: real("latitude"),
  longitude: real("longitude"),
});

export const propertyFeatures = sqliteTable("property_features", {
  id: text("id").primaryKey(),
  propertyId: text("property_id")
    .notNull()
    .references(() => properties.id),
  fieldKey: text("field_key").notNull(),
  fieldLabel: text("field_label").notNull(),
  fieldValue: text("field_value"),
  valueType: text("value_type").notNull().default("TEXT"),
});

export const propertyMedia = sqliteTable("property_media", {
  id: text("id").primaryKey(),
  propertyId: text("property_id")
    .notNull()
    .references(() => properties.id),
  mediaType: text("media_type").notNull().default("IMAGE"),
  category: text("category").notNull().default("GENERAL"),
  fileName: text("file_name").notNull(),
  relativeFilePath: text("relative_file_path").notNull(),
  mimeType: text("mime_type").notNull(),
  fileSizeBytes: integer("file_size_bytes").notNull(),
  checksumSha256: text("checksum_sha256").notNull(),
  isPrimary: integer("is_primary", { mode: "boolean" })
    .notNull()
    .default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  uploadedAt: text("uploaded_at").notNull(),
});

export const propertySequences = sqliteTable("property_sequences", {
  name: text("name").primaryKey(),
  nextVal: integer("next_val").notNull().default(1),
});

export const mediaDeletionTasks = sqliteTable("media_deletion_tasks", {
  id: text("id").primaryKey(),
  mediaId: text("media_id").notNull(),
  propertyId: text("property_id").notNull(),
  relativeFilePath: text("relative_file_path").notNull().default(""),
  stagedPath: text("staged_path").notNull().default(""),
  status: text("status").notNull().default("INTENT"),
  lastError: text("last_error"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const propertyVerifications = sqliteTable(
  "property_verifications",
  {
    id: text("id").primaryKey(),
    propertyId: text("property_id")
      .notNull()
      .references(() => properties.id),
    verificationGroup: text("verification_group").notNull(),
    status: text("status").notNull().default("UNVERIFIED"),
    note: text("note").notNull().default(""),
    verifiedAt: text("verified_at"),
  },
  (table) => [
    uniqueIndex("idx_property_verifications_unique_group").on(
      table.propertyId,
      table.verificationGroup,
    ),
  ],
);

export const propertyHistory = sqliteTable("property_history", {
  id: text("id").primaryKey(),
  propertyId: text("property_id")
    .notNull()
    .references(() => properties.id),
  fieldName: text("field_name").notNull(),
  oldValue: text("old_value"),
  newValue: text("new_value"),
  changeReason: text("change_reason"),
  changedAt: text("changed_at").notNull(),
});

export type PropertyTypeConfigRow = typeof propertyTypeConfigs.$inferSelect;
export type PropertyRow = typeof properties.$inferSelect;
export type PropertyLocationRow = typeof propertyLocations.$inferSelect;
export type PropertyFeatureRow = typeof propertyFeatures.$inferSelect;
export type PropertyMediaRow = typeof propertyMedia.$inferSelect;
export type PropertyVerificationRow = typeof propertyVerifications.$inferSelect;
export type PropertyHistoryRow = typeof propertyHistory.$inferSelect;

export const crawlJobs = sqliteTable("crawl_jobs", {
  id: text("id").primaryKey(),
  sourceId: text("source_id")
    .notNull()
    .references(() => propertySources.id),
  jobType: text("job_type").notNull(),
  status: text("status").notNull(),
  fileName: text("file_name"),
  totalItems: integer("total_items").notNull().default(0),
  successCount: integer("success_count").notNull().default(0),
  autoMergedCount: integer("auto_merged_count").notNull().default(0),
  pendingDuplicateCount: integer("pending_duplicate_count")
    .notNull()
    .default(0),
  errorCount: integer("error_count").notNull().default(0),
  errorMessage: text("error_message"),
  startedAt: text("started_at").notNull(),
  finishedAt: text("finished_at"),
});

export type CrawlJobRow = typeof crawlJobs.$inferSelect;

export const sourceRecords = sqliteTable("source_records", {
  id: text("id").primaryKey(),
  sourceId: text("source_id")
    .notNull()
    .references(() => propertySources.id),
  propertyId: text("property_id").references(() => properties.id),
  externalUrl: text("external_url"),
  rawPayload: text("raw_payload").notNull(),
  normalizedPayload: text("normalized_payload").notNull(),
  status: text("status").notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export type SourceRecordRow = typeof sourceRecords.$inferSelect;

export const crawlResults = sqliteTable("crawl_results", {
  id: text("id").primaryKey(),
  crawlJobId: text("crawl_job_id")
    .notNull()
    .references(() => crawlJobs.id),
  sourceRecordId: text("source_record_id").references(() => sourceRecords.id),
  rowNumber: integer("row_number").notNull(),
  status: text("status").notNull(),
  errorMessage: text("error_message"),
  createdAt: text("created_at").notNull(),
});

export type CrawlResultRow = typeof crawlResults.$inferSelect;

export const customers = sqliteTable("customers", {
  id: text("id").primaryKey(),
  fullName: text("full_name").notNull(),
  phone: text("phone"),
  email: text("email"),
  sourceTag: text("source_tag").notNull().default("MANUAL"),
  pipelineStage: text("pipeline_stage").notNull().default("NEW_LEAD"),
  budgetMinVnd: integer("budget_min_vnd"),
  budgetMaxVnd: integer("budget_max_vnd"),
  preferredPropertyType: text("preferred_property_type"),
  preferredAreaMinSqm: real("preferred_area_min_sqm"),
  preferredAreaMaxSqm: real("preferred_area_max_sqm"),
  preferredLocation: text("preferred_location"),
  notes: text("notes"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  deletedAt: text("deleted_at"),
});

export type CustomerRow = typeof customers.$inferSelect;

export const customerPropertyLinks = sqliteTable("customer_property_links", {
  id: text("id").primaryKey(),
  customerId: text("customer_id")
    .notNull()
    .references(() => customers.id),
  propertyId: text("property_id")
    .notNull()
    .references(() => properties.id),
  status: text("status").notNull().default("INTERESTED"),
  notes: text("notes"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export type CustomerPropertyLinkRow = typeof customerPropertyLinks.$inferSelect;

export const customerInteractions = sqliteTable("customer_interactions", {
  id: text("id").primaryKey(),
  customerId: text("customer_id")
    .notNull()
    .references(() => customers.id),
  propertyId: text("property_id").references(() => properties.id),
  type: text("type").notNull(),
  content: text("content").notNull(),
  occurredAt: text("occurred_at").notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export type CustomerInteractionRow = typeof customerInteractions.$inferSelect;

export const viewingAppointments = sqliteTable("viewing_appointments", {
  id: text("id").primaryKey(),
  customerId: text("customer_id")
    .notNull()
    .references(() => customers.id),
  propertyId: text("property_id")
    .notNull()
    .references(() => properties.id),
  scheduledAt: text("scheduled_at").notNull(),
  status: text("status").notNull().default("SCHEDULED"),
  notes: text("notes"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export type ViewingAppointmentRow = typeof viewingAppointments.$inferSelect;

export const crmTasks = sqliteTable("crm_tasks", {
  id: text("id").primaryKey(),
  customerId: text("customer_id")
    .notNull()
    .references(() => customers.id),
  propertyId: text("property_id").references(() => properties.id),
  title: text("title").notNull(),
  description: text("description"),
  dueAt: text("due_at"),
  status: text("status").notNull().default("OPEN"),
  priority: text("priority").notNull().default("MEDIUM"),
  completedAt: text("completed_at"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export type CrmTaskRow = typeof crmTasks.$inferSelect;

export const deals = sqliteTable("deals", {
  id: text("id").primaryKey(),
  code: text("code").notNull().unique(),
  propertyId: text("property_id")
    .notNull()
    .references(() => properties.id, { onDelete: "restrict" }),
  primaryCustomerId: text("primary_customer_id")
    .notNull()
    .references(() => customers.id, { onDelete: "restrict" }),
  coBuyerNotes: text("co_buyer_notes"),
  transactionType: text("transaction_type").notNull().default("SALE"),
  status: text("status").notNull().default("NEGOTIATING"),
  askingPriceVnd: integer("asking_price_vnd"),
  agreedPriceVnd: integer("agreed_price_vnd"),
  depositAmountVnd: integer("deposit_amount_vnd"),
  depositDate: text("deposit_date"),
  contractDate: text("contract_date"),
  openedAt: text("opened_at").notNull(),
  completedAt: text("completed_at"),
  closedAt: text("closed_at"),
  failureReason: text("failure_reason"),
  failureNote: text("failure_note"),
  notes: text("notes"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  deletedAt: text("deleted_at"),
});

export type DealRow = typeof deals.$inferSelect;

export const dealHistory = sqliteTable("deal_history", {
  id: text("id").primaryKey(),
  dealId: text("deal_id")
    .notNull()
    .references(() => deals.id, { onDelete: "restrict" }),
  fieldName: text("field_name").notNull(),
  oldValue: text("old_value"),
  newValue: text("new_value"),
  changeReason: text("change_reason"),
  changedAt: text("changed_at").notNull(),
});

export type DealHistoryRow = typeof dealHistory.$inferSelect;

export const propertyViewings = sqliteTable("property_viewings", {
  id: text("id").primaryKey(),
  customerId: text("customer_id")
    .notNull()
    .references(() => customers.id, { onDelete: "restrict" }),
  propertyId: text("property_id")
    .notNull()
    .references(() => properties.id, { onDelete: "restrict" }),
  appointmentId: text("appointment_id").references(
    () => viewingAppointments.id,
    { onDelete: "set null" },
  ),
  dealId: text("deal_id").references(() => deals.id, { onDelete: "set null" }),
  viewedAt: text("viewed_at").notNull(),
  guideName: text("guide_name"),
  outcome: text("outcome").notNull().default("CONSIDERING"),
  interestLevel: integer("interest_level"),
  offeredPriceVnd: integer("offered_price_vnd"),
  customerFeedback: text("customer_feedback"),
  rejectionReason: text("rejection_reason"),
  nextActionNote: text("next_action_note"),
  notes: text("notes"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  deletedAt: text("deleted_at"),
});

export type PropertyViewingRow = typeof propertyViewings.$inferSelect;

export const dealCommissions = sqliteTable("deal_commissions", {
  id: text("id").primaryKey(),
  dealId: text("deal_id")
    .notNull()
    .unique()
    .references(() => deals.id, { onDelete: "restrict" }),
  calcMode: text("calc_mode").notNull().default("PERCENT"),
  rateBps: integer("rate_bps"),
  fixedAmountVnd: integer("fixed_amount_vnd"),
  expectedGrossVnd: integer("expected_gross_vnd").notNull(),
  splitOutVnd: integer("split_out_vnd").notNull().default(0),
  expectedNetVnd: integer("expected_net_vnd").notNull(),
  notes: text("notes"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export type DealCommissionRow = typeof dealCommissions.$inferSelect;

export const commissionReceipts = sqliteTable("commission_receipts", {
  id: text("id").primaryKey(),
  dealCommissionId: text("deal_commission_id")
    .notNull()
    .references(() => dealCommissions.id, { onDelete: "restrict" }),
  dealId: text("deal_id")
    .notNull()
    .references(() => deals.id, { onDelete: "restrict" }),
  amountVnd: integer("amount_vnd").notNull(),
  receivedAt: text("received_at").notNull(),
  paymentMethod: text("payment_method").notNull().default("BANK_TRANSFER"),
  payerName: text("payer_name"),
  referenceCode: text("reference_code"),
  idempotencyKey: text("idempotency_key").unique(),
  status: text("status").notNull().default("ACTIVE"),
  voidedAt: text("voided_at"),
  voidReason: text("void_reason"),
  notes: text("notes"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export type CommissionReceiptRow = typeof commissionReceipts.$inferSelect;

export const financialTransactions = sqliteTable("financial_transactions", {
  id: text("id").primaryKey(),
  type: text("type").notNull(),
  category: text("category").notNull(),
  amountVnd: integer("amount_vnd").notNull(),
  occurredAt: text("occurred_at").notNull(),
  dealId: text("deal_id").references(() => deals.id, { onDelete: "set null" }),
  propertyId: text("property_id").references(() => properties.id, {
    onDelete: "set null",
  }),
  commissionReceiptId: text("commission_receipt_id")
    .unique()
    .references(() => commissionReceipts.id, { onDelete: "restrict" }),
  status: text("status").notNull().default("ACTIVE"),
  paymentMethod: text("payment_method").notNull().default("BANK_TRANSFER"),
  description: text("description").notNull(),
  notes: text("notes"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export type FinancialTransactionRow = typeof financialTransactions.$inferSelect;

export const marketingDrafts = sqliteTable("marketing_drafts", {
  id: text("id").primaryKey(),
  propertyId: text("property_id")
    .notNull()
    .references(() => properties.id, { onDelete: "restrict" }),
  platform: text("platform").notNull(),
  marketingPurpose: text("marketing_purpose")
    .notNull()
    .default("OWNER_OCCUPIER"),
  targetAudience: text("target_audience")
    .notNull()
    .default("OWNER_OCCUPIER_BUYER"),
  customerId: text("customer_id").references(() => customers.id, {
    onDelete: "set null",
  }),
  headline: text("headline").notNull(),
  body: text("body").notNull(),
  caption: text("caption"),
  hashtags: text("hashtags"),
  cta: text("cta"),
  originalGeneratedJson: text("original_generated_json"),
  status: text("status").notNull().default("DRAFT"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export type MarketingDraftRow = typeof marketingDrafts.$inferSelect;

export const propertyImages = sqliteTable("property_images", {
  id: text("id").primaryKey(),
  propertyId: text("property_id")
    .notNull()
    .references(() => properties.id, { onDelete: "restrict" }),
  sourceId: text("source_id").references(() => propertySources.id, {
    onDelete: "set null",
  }),
  sourceRecordId: text("source_record_id").references(() => sourceRecords.id, {
    onDelete: "set null",
  }),
  localMediaId: text("local_media_id").references(() => propertyMedia.id, {
    onDelete: "set null",
  }),
  originType: text("origin_type").notNull().default("EXTERNAL_DISCOVERED"),
  originalUrl: text("original_url"),
  normalizedUrl: text("normalized_url"),
  localAssetPath: text("local_asset_path"),
  cacheThumbPath: text("cache_thumb_path"),
  displayOrder: integer("display_order").notNull().default(0),
  isPrimary: integer("is_primary", { mode: "boolean" })
    .notNull()
    .default(false),
  imageRole: text("image_role").notNull().default("GENERAL"),
  mimeType: text("mime_type"),
  width: integer("width"),
  height: integer("height"),
  fileSizeBytes: integer("file_size_bytes"),
  contentHashSha256: text("content_hash_sha256"),
  status: text("status").notNull().default("ACTIVE"),
  sourceListingUrl: text("source_listing_url"),
  discoveredAt: text("discovered_at").notNull(),
  extractionMethod: text("extraction_method").notNull().default("SINGLE_URL_SCAN"),
  authorizationStatus: text("authorization_status")
    .notNull()
    .default("PERMISSION_REQUIRED"),
  displayPermission: text("display_permission")
    .notNull()
    .default("PERMISSION_REQUIRED"),
  cachePermission: text("cache_permission")
    .notNull()
    .default("PERMISSION_REQUIRED"),
  retentionPermission: text("retention_permission")
    .notNull()
    .default("NOT_ALLOWED"),
  commercialReusePermission: text("commercial_reuse_permission")
    .notNull()
    .default("NOT_ALLOWED"),
  permissionConditionsJson: text("permission_conditions_json"),
  permissionEvidence: text("permission_evidence"),
  permissionRecordedBy: text("permission_recorded_by"),
  permissionRecordedAt: text("permission_recorded_at"),
  permissionExpiresAt: text("permission_expires_at"),
  lastFetchStatus: text("last_fetch_status").notNull().default("NEVER"),
  lastFetchError: text("last_fetch_error"),
  attributionText: text("attribution_text"),
  lastCheckedAt: text("last_checked_at"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export type PropertyImageRow = typeof propertyImages.$inferSelect;

export const commissionAllocations = sqliteTable("commission_allocations", {
  id: text("id").primaryKey(),
  dealCommissionId: text("deal_commission_id")
    .notNull()
    .references(() => dealCommissions.id, { onDelete: "restrict" }),
  dealId: text("deal_id")
    .notNull()
    .references(() => deals.id, { onDelete: "restrict" }),
  participantName: text("participant_name").notNull(),
  participantRole: text("participant_role").notNull().default("BROKER"),
  shareBps: integer("share_bps"),
  allocatedVnd: integer("allocated_vnd").notNull(),
  settledVnd: integer("settled_vnd").notNull().default(0),
  settlementStatus: text("settlement_status").notNull().default("PENDING"),
  notes: text("notes"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export type CommissionAllocationRow = typeof commissionAllocations.$inferSelect;

export const automationEvents = sqliteTable("automation_events", {
  id: text("id").primaryKey(),
  eventType: text("event_type").notNull(),
  aggregateType: text("aggregate_type").notNull(),
  aggregateId: text("aggregate_id").notNull(),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  payloadJson: text("payload_json").notNull(),
  status: text("status").notNull().default("PENDING"),
  attemptCount: integer("attempt_count").notNull().default(0),
  maxAttempts: integer("max_attempts").notNull().default(3),
  lastError: text("last_error"),
  createdAt: text("created_at").notNull(),
  processedAt: text("processed_at"),
});

export type AutomationEventRow = typeof automationEvents.$inferSelect;
