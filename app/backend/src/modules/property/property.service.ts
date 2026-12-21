import crypto from "node:crypto";
import {
  and,
  asc,
  desc,
  eq,
  gte,
  isNull,
  lte,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import type * as schema from "../../core/db/schema.js";
import { withDbTransaction } from "../../core/db/transaction.js";
import {
  properties,
  propertyFeatures,
  propertyHistory,
  propertyLocations,
  propertySequences,
  propertySources,
  propertyTypeConfigs,
  propertyVerifications,
  type PropertyFeatureRow,
  type PropertyLocationRow,
  type PropertyRow,
} from "../../core/db/schema.js";
import { PRESET_METADATA_CUSTOM_FIELD_LABELS } from "../import/import.presets.js";
import { matchesVietnameseQuery } from "./vietnameseSearch.js";
import {
  DEFAULT_PROPERTY_TYPES,
  getPropertyTypeDefinition,
  isValidCalendarDate,
  type CustomFieldDefinition,
} from "./propertyTypeConfig.js";
import { VERIFICATION_GROUPS } from "./verificationConstants.js";

export const TRANSACTION_TYPES = ["SALE", "RENT"] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export const AVAILABILITY_STATUSES = [
  "NEWLY_COLLECTED",
  "FOR_SALE",
  "FOR_RENT",
  "ON_HOLD",
  "TRANSACTED",
  "UNAVAILABLE",
] as const;
export type AvailabilityStatus = (typeof AVAILABILITY_STATUSES)[number];

export const VERIFICATION_STATUSES = [
  "UNVERIFIED",
  "IN_PROGRESS",
  "VERIFIED",
  "NEEDS_REVERIFICATION",
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export class PropertyError extends Error {
  constructor(
    public readonly code: string,
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = "PropertyError";
  }
}

export interface PropertyLocationInput {
  province?: string | null;
  district?: string | null;
  ward?: string | null;
  street?: string | null;
  fullAddress?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface PropertyCustomFieldInput {
  fieldKey: string;
  fieldValue: string | null;
}

export interface CreatePropertyInput {
  title: string;
  transactionType: TransactionType;
  propertyTypeCode: string;
  priceVnd?: number | null;
  areaSqm?: number | null;
  availabilityStatus?: AvailabilityStatus;
  verificationStatus?: VerificationStatus;
  sourceId?: string | null;
  notes?: string;
  location?: PropertyLocationInput | null;
  customFields?: PropertyCustomFieldInput[];
}

export interface UpdatePropertyInput {
  title?: string;
  transactionType?: TransactionType;
  propertyTypeCode?: string;
  priceVnd?: number | null;
  areaSqm?: number | null;
  availabilityStatus?: AvailabilityStatus;
  verificationStatus?: VerificationStatus;
  sourceId?: string | null;
  notes?: string;
  location?: PropertyLocationInput | null;
  customFields?: PropertyCustomFieldInput[];
  changeReason?: string;
}

export type PropertyServiceHistoryWriter = (
  db: LibSQLDatabase<typeof schema>,
  entry: {
    id: string;
    propertyId: string;
    fieldName: string;
    oldValue: string | null;
    newValue: string | null;
    changeReason: string | null;
    changedAt: string;
  },
) => Promise<void>;

const defaultPropertyHistoryWriter: PropertyServiceHistoryWriter = async (
  db,
  entry,
) => {
  await db.insert(propertyHistory).values(entry);
};

function serializeLocationForHistory(
  loc:
    | {
        province?: string | null;
        district?: string | null;
        ward?: string | null;
        street?: string | null;
        fullAddress?: string | null;
        latitude?: number | null;
        longitude?: number | null;
      }
    | null
    | undefined,
): string | null {
  if (!loc) return null;
  const normalized = {
    province: loc.province ?? null,
    district: loc.district ?? null,
    ward: loc.ward ?? null,
    street: loc.street ?? null,
    fullAddress: loc.fullAddress ?? null,
    latitude: loc.latitude ?? null,
    longitude: loc.longitude ?? null,
  };
  if (Object.values(normalized).every((v) => v === null)) {
    return null;
  }
  return JSON.stringify(normalized);
}

function serializeCustomFieldsForHistory(
  fields: Array<{ fieldKey: string; fieldValue: string | null }>,
): string | null {
  if (fields.length === 0) return null;
  const sorted = [...fields]
    .map((f) => ({ fieldKey: f.fieldKey, fieldValue: f.fieldValue }))
    .sort((a, b) => a.fieldKey.localeCompare(b.fieldKey));
  return JSON.stringify(sorted);
}

export interface PublicPropertyDto {
  id: string;
  code: string;
  title: string;
  transactionType: string;
  propertyTypeCode: string;
  priceVnd: number | null;
  areaSqm: number | null;
  unitPricePerSqm: number | null;
  availabilityStatus: string;
  verificationStatus: string;
  sourceId: string | null;
  notes: string;
  location: Omit<PropertyLocationRow, "id" | "propertyId"> | null;
  customFields: Array<{
    fieldKey: string;
    fieldLabel: string;
    fieldValue: string | null;
    valueType: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export function calculateUnitPricePerSqm(
  priceVnd: number | null,
  areaSqm: number | null,
): number | null {
  if (
    priceVnd === null ||
    priceVnd === undefined ||
    areaSqm === null ||
    areaSqm === undefined ||
    areaSqm <= 0 ||
    priceVnd < 0
  ) {
    return null;
  }
  return Math.round(priceVnd / areaSqm);
}

function toPublicPropertyDto(
  row: PropertyRow,
  location: PropertyLocationRow | null,
  features: PropertyFeatureRow[],
): PublicPropertyDto {
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    transactionType: row.transactionType,
    propertyTypeCode: row.propertyTypeCode,
    priceVnd: row.priceVnd,
    areaSqm: row.areaSqm,
    unitPricePerSqm: calculateUnitPricePerSqm(row.priceVnd, row.areaSqm),
    availabilityStatus: row.availabilityStatus,
    verificationStatus: row.verificationStatus,
    sourceId: row.sourceId,
    notes: row.notes,
    location: location
      ? {
          province: location.province,
          district: location.district,
          ward: location.ward,
          street: location.street,
          fullAddress: location.fullAddress,
          latitude: location.latitude,
          longitude: location.longitude,
        }
      : null,
    customFields: features.map((f) => ({
      fieldKey: f.fieldKey,
      fieldLabel: f.fieldLabel,
      fieldValue: f.fieldValue,
      valueType: f.valueType,
    })),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function validateCustomFieldValue(
  def: CustomFieldDefinition,
  value: string | null,
): string | null {
  if (value === null || value.trim() === "") {
    return null;
  }
  const trimmed = value.trim();
  switch (def.valueType) {
    case "NUMBER": {
      const num = Number(trimmed);
      if (!Number.isFinite(num)) {
        throw new PropertyError(
          "INVALID_CUSTOM_FIELD_VALUE",
          400,
          `Trường "${def.fieldLabel}" phải là số hợp lệ.`,
        );
      }
      return String(num);
    }
    case "BOOLEAN": {
      if (trimmed !== "true" && trimmed !== "false") {
        throw new PropertyError(
          "INVALID_CUSTOM_FIELD_VALUE",
          400,
          `Trường "${def.fieldLabel}" phải là true hoặc false.`,
        );
      }
      return trimmed;
    }
    case "DATE": {
      if (!isValidCalendarDate(trimmed)) {
        throw new PropertyError(
          "INVALID_CUSTOM_FIELD_VALUE",
          400,
          `Trường "${def.fieldLabel}" phải là ngày hợp lệ (YYYY-MM-DD).`,
        );
      }
      return trimmed;
    }
    case "SELECT": {
      if (def.options && !def.options.includes(trimmed)) {
        throw new PropertyError(
          "INVALID_CUSTOM_FIELD_VALUE",
          400,
          `Giá trị "${trimmed}" không hợp lệ cho trường "${def.fieldLabel}".`,
        );
      }
      return trimmed;
    }
    case "TEXT":
    default:
      return trimmed;
  }
}

export interface ListPropertiesInput {
  keyword?: string;
  ftsQuery?: string;
  transactionType?: TransactionType;
  propertyTypeCode?: string;
  province?: string;
  district?: string;
  ward?: string;
  minPrice?: number;
  maxPrice?: number;
  minArea?: number;
  maxArea?: number;
  availabilityStatus?: AvailabilityStatus;
  verificationStatus?: VerificationStatus;
  sourceId?: string;
  sortBy?: "updatedAt" | "createdAt" | "priceVnd" | "areaSqm" | "title";
  sortOrder?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

function sanitizeFts5Query(raw: string): string | null {
  const tokens = raw
    .trim()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && !/^(AND|OR|NOT|NEAR)$/i.test(t));

  if (tokens.length === 0) {
    return null;
  }
  if (tokens.length <= 3) {
    return `"${tokens.join(" ")}"`;
  }
  return tokens.map((t) => `"${t}"`).join(" ");
}

export class PropertyService {
  constructor(
    private readonly db: LibSQLDatabase<typeof schema>,
    private readonly historyWriter: PropertyServiceHistoryWriter = defaultPropertyHistoryWriter,
  ) {}

  private async withTransaction<T>(fn: () => Promise<T>): Promise<T> {
    return withDbTransaction(this.db, fn);
  }

  async listPropertyTypes() {
    const rows = await this.db
      .select()
      .from(propertyTypeConfigs)
      .where(eq(propertyTypeConfigs.isActive, true))
      .orderBy(propertyTypeConfigs.sortOrder);

    return rows.map((row) => {
      const def = getPropertyTypeDefinition(row.code);
      return {
        code: row.code,
        categoryGroup: row.categoryGroup,
        displayName: row.displayName,
        isDefault: row.isDefault,
        isActive: row.isActive,
        sortOrder: row.sortOrder,
        customFields: def?.customFields ?? [],
      };
    });
  }

  private async assertValidPropertyType(code: string): Promise<void> {
    const rows = await this.db
      .select()
      .from(propertyTypeConfigs)
      .where(
        and(
          eq(propertyTypeConfigs.code, code),
          eq(propertyTypeConfigs.isActive, true),
        ),
      )
      .limit(1);
    if (rows.length === 0) {
      throw new PropertyError(
        "INVALID_PROPERTY_TYPE",
        400,
        `Loại hình bất động sản "${code}" không tồn tại hoặc đã ngừng hoạt động.`,
      );
    }
  }

  private async assertValidSourceId(sourceId: string): Promise<void> {
    const rows = await this.db
      .select({ id: propertySources.id })
      .from(propertySources)
      .where(
        and(
          eq(propertySources.id, sourceId),
          isNull(propertySources.deletedAt),
        ),
      )
      .limit(1);
    if (rows.length === 0) {
      throw new PropertyError(
        "SOURCE_NOT_FOUND",
        400,
        "Nguồn hàng được chọn không tồn tại hoặc đã bị xóa.",
      );
    }
  }

  private resolveAndValidateCustomFields(
    propertyTypeCode: string,
    inputs: PropertyCustomFieldInput[],
  ): Array<{
    fieldKey: string;
    fieldLabel: string;
    fieldValue: string | null;
    valueType: string;
  }> {
    const def =
      getPropertyTypeDefinition(propertyTypeCode) ??
      DEFAULT_PROPERTY_TYPES.find((t) => t.code === propertyTypeCode);
    const allowedMap = new Map(
      (def?.customFields ?? []).map((f) => [f.fieldKey, f]),
    );

    const seen = new Set<string>();
    const result: Array<{
      fieldKey: string;
      fieldLabel: string;
      fieldValue: string | null;
      valueType: string;
    }> = [];

    for (const item of inputs) {
      const fieldDef = allowedMap.get(item.fieldKey);
      if (!fieldDef) {
        const presetLabel = PRESET_METADATA_CUSTOM_FIELD_LABELS[item.fieldKey];
        if (presetLabel) {
          if (seen.has(item.fieldKey)) continue;
          seen.add(item.fieldKey);
          const trimmed = item.fieldValue?.trim() ?? "";
          if (trimmed !== "") {
            result.push({
              fieldKey: item.fieldKey,
              fieldLabel: presetLabel,
              fieldValue: trimmed,
              valueType: "TEXT",
            });
          }
          continue;
        }
        throw new PropertyError(
          "UNKNOWN_CUSTOM_FIELD",
          400,
          `Trường tùy chỉnh "${item.fieldKey}" không thuộc loại hình "${propertyTypeCode}".`,
        );
      }
      if (seen.has(item.fieldKey)) {
        continue;
      }
      seen.add(item.fieldKey);
      const validatedValue = validateCustomFieldValue(
        fieldDef,
        item.fieldValue,
      );
      if (validatedValue !== null) {
        result.push({
          fieldKey: fieldDef.fieldKey,
          fieldLabel: fieldDef.fieldLabel,
          fieldValue: validatedValue,
          valueType: fieldDef.valueType,
        });
      }
    }

    return result;
  }

  private async allocateNextCode(): Promise<string> {
    const updated = await this.db
      .update(propertySequences)
      .set({ nextVal: sql`${propertySequences.nextVal} + 1` })
      .where(eq(propertySequences.name, "BDS"))
      .returning({ allocated: sql<number>`${propertySequences.nextVal} - 1` });

    const allocated = Number(updated[0]?.allocated ?? 0);
    if (allocated > 0) {
      return `BDS-${String(allocated).padStart(4, "0")}`;
    }

    // Fallback initialization if sequence row was missing
    const res = await this.db
      .select({
        maxNum: sql<number>`COALESCE(MAX(CAST(SUBSTR(${properties.code}, 5) AS INTEGER)), 0)`,
      })
      .from(properties)
      .where(sql`${properties.code} LIKE 'BDS-%'`);
    const nextNum = Number(res[0]?.maxNum ?? 0) + 1;
    await this.db
      .insert(propertySequences)
      .values({ name: "BDS", nextVal: nextNum + 1 })
      .onConflictDoUpdate({
        target: propertySequences.name,
        set: { nextVal: nextNum + 1 },
      });
    return `BDS-${String(nextNum).padStart(4, "0")}`;
  }

  async listProperties(filters: ListPropertiesInput = {}) {
    const safePage = Math.max(1, filters.page ?? 1);
    const safePageSize = Math.min(100, Math.max(1, filters.pageSize ?? 20));
    const offset = (safePage - 1) * safePageSize;

    const conditions: SQL[] = [isNull(properties.deletedAt)];

    if (filters.transactionType) {
      conditions.push(eq(properties.transactionType, filters.transactionType));
    }
    if (filters.propertyTypeCode) {
      conditions.push(
        eq(properties.propertyTypeCode, filters.propertyTypeCode),
      );
    }
    if (filters.minPrice !== undefined) {
      conditions.push(gte(properties.priceVnd, filters.minPrice));
    }
    if (filters.maxPrice !== undefined) {
      conditions.push(lte(properties.priceVnd, filters.maxPrice));
    }
    if (filters.minArea !== undefined) {
      conditions.push(gte(properties.areaSqm, filters.minArea));
    }
    if (filters.maxArea !== undefined) {
      conditions.push(lte(properties.areaSqm, filters.maxArea));
    }
    if (filters.availabilityStatus) {
      conditions.push(
        eq(properties.availabilityStatus, filters.availabilityStatus),
      );
    }
    if (filters.verificationStatus) {
      conditions.push(
        eq(properties.verificationStatus, filters.verificationStatus),
      );
    }
    if (filters.sourceId) {
      conditions.push(eq(properties.sourceId, filters.sourceId));
    }
    if (filters.province) {
      const pattern = `%${filters.province}%`;
      conditions.push(
        sql`LOWER(COALESCE(${propertyLocations.province}, '')) LIKE LOWER(${pattern})`,
      );
    }
    const hasAccentAwareTextFilter = Boolean(
      (filters.keyword && filters.keyword.trim() !== "") ||
        (filters.district && filters.district.trim() !== ""),
    );

    if (filters.ward) {
      const pattern = `%${filters.ward}%`;
      conditions.push(
        sql`LOWER(COALESCE(${propertyLocations.ward}, '')) LIKE LOWER(${pattern})`,
      );
    }

    if (filters.ftsQuery && filters.ftsQuery.trim() !== "") {
      const ftsMatch = sanitizeFts5Query(filters.ftsQuery);
      if (!ftsMatch) {
        return {
          items: [],
          pagination: {
            page: safePage,
            pageSize: safePageSize,
            total: 0,
            totalPages: 1,
          },
        };
      }
      conditions.push(
        sql`${properties.id} IN (SELECT property_id FROM properties_fts WHERE properties_fts MATCH ${ftsMatch})`,
      );
    }

    const whereClause = and(...conditions);

    const sortColMap = {
      updatedAt: properties.updatedAt,
      createdAt: properties.createdAt,
      priceVnd: properties.priceVnd,
      areaSqm: properties.areaSqm,
      title: properties.title,
    } as const;
    const sortCol = sortColMap[filters.sortBy ?? "updatedAt"];
    const primaryOrder =
      filters.sortOrder === "asc" ? asc(sortCol) : desc(sortCol);

    let total: number;
    let rows: Array<{
      property: PropertyRow;
      location: PropertyLocationRow | null;
    }>;

    if (hasAccentAwareTextFilter) {
      const allCandidateRows = await this.db
        .select({
          property: properties,
          location: propertyLocations,
        })
        .from(properties)
        .leftJoin(
          propertyLocations,
          eq(propertyLocations.propertyId, properties.id),
        )
        .where(whereClause)
        .orderBy(primaryOrder, desc(properties.code), desc(properties.id));

      const filteredRows = allCandidateRows.filter((row) => {
        if (filters.district && filters.district.trim() !== "") {
          const okDistrict = matchesVietnameseQuery(
            [row.location?.ward, row.location?.district],
            filters.district,
          );
          if (!okDistrict) return false;
        }
        if (filters.keyword && filters.keyword.trim() !== "") {
          const okKw = matchesVietnameseQuery(
            [
              row.property.title,
              row.property.code,
              row.property.notes,
              row.location?.fullAddress,
              row.location?.ward,
              row.location?.district,
              row.location?.province,
              row.location?.street,
            ],
            filters.keyword,
          );
          if (!okKw) return false;
        }
        return true;
      });

      total = filteredRows.length;
      rows = filteredRows.slice(offset, offset + safePageSize);
    } else {
      const countRes = await this.db
        .select({ total: sql<number>`COUNT(*)` })
        .from(properties)
        .leftJoin(
          propertyLocations,
          eq(propertyLocations.propertyId, properties.id),
        )
        .where(whereClause);
      total = Number(countRes[0]?.total ?? 0);

      rows = await this.db
        .select({
          property: properties,
          location: propertyLocations,
        })
        .from(properties)
        .leftJoin(
          propertyLocations,
          eq(propertyLocations.propertyId, properties.id),
        )
        .where(whereClause)
        .orderBy(primaryOrder, desc(properties.code), desc(properties.id))
        .limit(safePageSize)
        .offset(offset);
    }

    const items: PublicPropertyDto[] = [];
    for (const row of rows) {
      const featRows = await this.db
        .select()
        .from(propertyFeatures)
        .where(eq(propertyFeatures.propertyId, row.property.id));
      items.push(
        toPublicPropertyDto(row.property, row.location ?? null, featRows),
      );
    }

    return {
      items,
      pagination: {
        page: safePage,
        pageSize: safePageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / safePageSize)),
      },
    };
  }

  async getPropertyById(id: string): Promise<PublicPropertyDto> {
    const rows = await this.db
      .select()
      .from(properties)
      .where(and(eq(properties.id, id), isNull(properties.deletedAt)))
      .limit(1);

    const row = rows[0];
    if (!row) {
      throw new PropertyError(
        "PROPERTY_NOT_FOUND",
        404,
        "Không tìm thấy hồ sơ bất động sản.",
      );
    }

    const [locRows, featRows] = await Promise.all([
      this.db
        .select()
        .from(propertyLocations)
        .where(eq(propertyLocations.propertyId, row.id))
        .limit(1),
      this.db
        .select()
        .from(propertyFeatures)
        .where(eq(propertyFeatures.propertyId, row.id)),
    ]);

    return toPublicPropertyDto(row, locRows[0] ?? null, featRows);
  }

  private async syncPropertyFts(propertyId: string): Promise<void> {
    await this.db.run(
      sql`DELETE FROM properties_fts WHERE property_id = ${propertyId}`,
    );
    const propRows = await this.db
      .select()
      .from(properties)
      .where(and(eq(properties.id, propertyId), isNull(properties.deletedAt)))
      .limit(1);
    const prop = propRows[0];
    if (!prop) {
      return;
    }
    const locRows = await this.db
      .select()
      .from(propertyLocations)
      .where(eq(propertyLocations.propertyId, propertyId))
      .limit(1);
    const loc = locRows[0];
    await this.db.run(sql`
      INSERT INTO properties_fts (
        property_id, code, title, notes, full_address, district, province
      ) VALUES (
        ${prop.id},
        ${prop.code},
        ${prop.title},
        ${prop.notes},
        ${loc?.fullAddress ?? ""},
        ${loc?.district ?? ""},
        ${loc?.province ?? ""}
      )
    `);
  }

  async createProperty(input: CreatePropertyInput): Promise<PublicPropertyDto> {
    return this.withTransaction(() => this.createPropertyInCurrentTx(input));
  }

  /**
   * Executes property creation within an already-open `withDbTransaction`
   * boundary (used by atomic multi-table workflows such as PBI-009 import).
   */
  async createPropertyInCurrentTx(
    input: CreatePropertyInput,
  ): Promise<PublicPropertyDto> {
    await this.assertValidPropertyType(input.propertyTypeCode);
    if (input.sourceId) {
      await this.assertValidSourceId(input.sourceId);
    }

    const validatedFeatures = this.resolveAndValidateCustomFields(
      input.propertyTypeCode,
      input.customFields ?? [],
    );

    {
      const nowIso = new Date().toISOString();
      const id = crypto.randomUUID();
      const code = await this.allocateNextCode();

      const newRow: PropertyRow = {
        id,
        code,
        title: input.title.trim(),
        transactionType: input.transactionType,
        propertyTypeCode: input.propertyTypeCode,
        priceVnd: input.priceVnd ?? null,
        areaSqm: input.areaSqm ?? null,
        availabilityStatus: input.availabilityStatus ?? "NEWLY_COLLECTED",
        verificationStatus: input.verificationStatus ?? "UNVERIFIED",
        sourceId: input.sourceId ?? null,
        notes: input.notes ?? "",
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      };

      await this.db.insert(properties).values(newRow);

      let locRow: PropertyLocationRow | null = null;
      if (input.location) {
        locRow = {
          id: crypto.randomUUID(),
          propertyId: id,
          province: input.location.province ?? null,
          district: input.location.district ?? null,
          ward: input.location.ward ?? null,
          street: input.location.street ?? null,
          fullAddress: input.location.fullAddress ?? null,
          latitude: input.location.latitude ?? null,
          longitude: input.location.longitude ?? null,
        };
        await this.db.insert(propertyLocations).values(locRow);
      }

      const featRows: PropertyFeatureRow[] = validatedFeatures.map((f) => ({
        id: crypto.randomUUID(),
        propertyId: id,
        fieldKey: f.fieldKey,
        fieldLabel: f.fieldLabel,
        fieldValue: f.fieldValue,
        valueType: f.valueType,
      }));

      if (featRows.length > 0) {
        await this.db.insert(propertyFeatures).values(featRows);
      }

      await this.db.insert(propertyVerifications).values(
        VERIFICATION_GROUPS.map((group) => ({
          id: crypto.randomUUID(),
          propertyId: id,
          verificationGroup: group,
          status: "UNVERIFIED",
          note: "",
          verifiedAt: null,
        })),
      );

      await this.historyWriter(this.db, {
        id: crypto.randomUUID(),
        propertyId: id,
        fieldName: "PropertyCreated",
        oldValue: null,
        newValue: JSON.stringify({
          code,
          title: newRow.title,
          transactionType: newRow.transactionType,
          propertyTypeCode: newRow.propertyTypeCode,
          priceVnd: newRow.priceVnd,
          areaSqm: newRow.areaSqm,
          availabilityStatus: newRow.availabilityStatus,
          verificationStatus: newRow.verificationStatus,
        }),
        changeReason: null,
        changedAt: nowIso,
      });

      await this.syncPropertyFts(id);

      return toPublicPropertyDto(newRow, locRow, featRows);
    }
  }

  async updateProperty(
    id: string,
    input: UpdatePropertyInput,
  ): Promise<PublicPropertyDto> {
    const existingRows = await this.db
      .select()
      .from(properties)
      .where(and(eq(properties.id, id), isNull(properties.deletedAt)))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) {
      throw new PropertyError(
        "PROPERTY_NOT_FOUND",
        404,
        "Không tìm thấy hồ sơ bất động sản.",
      );
    }

    if (input.propertyTypeCode !== undefined) {
      await this.assertValidPropertyType(input.propertyTypeCode);
    }
    if (input.sourceId) {
      await this.assertValidSourceId(input.sourceId);
    }

    await this.withTransaction(async () => {
      const txExistingRows = await this.db
        .select()
        .from(properties)
        .where(and(eq(properties.id, id), isNull(properties.deletedAt)))
        .limit(1);
      const txExisting = txExistingRows[0];
      if (!txExisting) {
        throw new PropertyError(
          "PROPERTY_NOT_FOUND",
          404,
          "Không tìm thấy hồ sơ bất động sản.",
        );
      }

      const nextTypeCode =
        input.propertyTypeCode ?? txExisting.propertyTypeCode;
      const nowIso = new Date().toISOString();
      const updatedFields = {
        title:
          input.title !== undefined ? input.title.trim() : txExisting.title,
        transactionType: input.transactionType ?? txExisting.transactionType,
        propertyTypeCode: nextTypeCode,
        priceVnd:
          input.priceVnd !== undefined ? input.priceVnd : txExisting.priceVnd,
        areaSqm:
          input.areaSqm !== undefined ? input.areaSqm : txExisting.areaSqm,
        availabilityStatus:
          input.availabilityStatus ?? txExisting.availabilityStatus,
        verificationStatus:
          input.verificationStatus ?? txExisting.verificationStatus,
        sourceId:
          input.sourceId !== undefined ? input.sourceId : txExisting.sourceId,
        notes: input.notes !== undefined ? input.notes : txExisting.notes,
        updatedAt: nowIso,
      };

      const changeReason = input.changeReason ?? null;
      const historyEntries: Array<{
        id: string;
        propertyId: string;
        fieldName: string;
        oldValue: string | null;
        newValue: string | null;
        changeReason: string | null;
        changedAt: string;
      }> = [];

      const pushIfChanged = (
        fieldName: string,
        oldVal: string | number | null | undefined,
        newVal: string | number | null | undefined,
      ) => {
        const oldStr =
          oldVal === null || oldVal === undefined ? null : String(oldVal);
        const newStr =
          newVal === null || newVal === undefined ? null : String(newVal);
        if (oldStr !== newStr) {
          historyEntries.push({
            id: crypto.randomUUID(),
            propertyId: id,
            fieldName,
            oldValue: oldStr,
            newValue: newStr,
            changeReason,
            changedAt: nowIso,
          });
        }
      };

      pushIfChanged("Title", txExisting.title, updatedFields.title);
      pushIfChanged(
        "TransactionType",
        txExisting.transactionType,
        updatedFields.transactionType,
      );
      pushIfChanged(
        "PropertyTypeCode",
        txExisting.propertyTypeCode,
        updatedFields.propertyTypeCode,
      );
      pushIfChanged("PriceVnd", txExisting.priceVnd, updatedFields.priceVnd);
      pushIfChanged("AreaSqm", txExisting.areaSqm, updatedFields.areaSqm);
      pushIfChanged(
        "AvailabilityStatus",
        txExisting.availabilityStatus,
        updatedFields.availabilityStatus,
      );
      pushIfChanged(
        "VerificationStatus",
        txExisting.verificationStatus,
        updatedFields.verificationStatus,
      );
      pushIfChanged("SourceId", txExisting.sourceId, updatedFields.sourceId);
      pushIfChanged("Notes", txExisting.notes, updatedFields.notes);

      if (input.location !== undefined) {
        const existingLocRows = await this.db
          .select()
          .from(propertyLocations)
          .where(eq(propertyLocations.propertyId, id))
          .limit(1);
        const oldLocSerialized = serializeLocationForHistory(
          existingLocRows[0] ?? null,
        );
        const newLocSerialized = serializeLocationForHistory(input.location);
        if (oldLocSerialized !== newLocSerialized) {
          historyEntries.push({
            id: crypto.randomUUID(),
            propertyId: id,
            fieldName: "Location",
            oldValue: oldLocSerialized,
            newValue: newLocSerialized,
            changeReason,
            changedAt: nowIso,
          });
        }
        await this.db
          .delete(propertyLocations)
          .where(eq(propertyLocations.propertyId, id));
        if (input.location !== null) {
          await this.db.insert(propertyLocations).values({
            id: crypto.randomUUID(),
            propertyId: id,
            province: input.location.province ?? null,
            district: input.location.district ?? null,
            ward: input.location.ward ?? null,
            street: input.location.street ?? null,
            fullAddress: input.location.fullAddress ?? null,
            latitude: input.location.latitude ?? null,
            longitude: input.location.longitude ?? null,
          });
        }
      }

      if (input.customFields !== undefined) {
        const existingFeatures = await this.db
          .select()
          .from(propertyFeatures)
          .where(eq(propertyFeatures.propertyId, id));
        const validatedFeatures = this.resolveAndValidateCustomFields(
          nextTypeCode,
          input.customFields,
        );
        const oldCfSerialized =
          serializeCustomFieldsForHistory(existingFeatures);
        const newCfSerialized =
          serializeCustomFieldsForHistory(validatedFeatures);
        if (oldCfSerialized !== newCfSerialized) {
          historyEntries.push({
            id: crypto.randomUUID(),
            propertyId: id,
            fieldName: "CustomFields",
            oldValue: oldCfSerialized,
            newValue: newCfSerialized,
            changeReason,
            changedAt: nowIso,
          });
        }
        await this.db
          .delete(propertyFeatures)
          .where(eq(propertyFeatures.propertyId, id));
        if (validatedFeatures.length > 0) {
          await this.db.insert(propertyFeatures).values(
            validatedFeatures.map((f) => ({
              id: crypto.randomUUID(),
              propertyId: id,
              fieldKey: f.fieldKey,
              fieldLabel: f.fieldLabel,
              fieldValue: f.fieldValue,
              valueType: f.valueType,
            })),
          );
        }
      } else if (nextTypeCode !== txExisting.propertyTypeCode) {
        // DEF-04: Type changed & customFields omitted -> retain only compatible fields & revalidate
        const existingFeatures = await this.db
          .select()
          .from(propertyFeatures)
          .where(eq(propertyFeatures.propertyId, id));

        const nextTypeDef =
          getPropertyTypeDefinition(nextTypeCode) ??
          DEFAULT_PROPERTY_TYPES.find((t) => t.code === nextTypeCode);
        const allowedMap = new Map(
          (nextTypeDef?.customFields ?? []).map((f) => [f.fieldKey, f]),
        );

        const compatibleInputs: PropertyCustomFieldInput[] = existingFeatures
          .filter((f) => allowedMap.has(f.fieldKey))
          .map((f) => ({
            fieldKey: f.fieldKey,
            fieldValue: f.fieldValue,
          }));

        const revalidated = this.resolveAndValidateCustomFields(
          nextTypeCode,
          compatibleInputs,
        );

        const oldCfSerialized =
          serializeCustomFieldsForHistory(existingFeatures);
        const newCfSerialized = serializeCustomFieldsForHistory(revalidated);
        if (oldCfSerialized !== newCfSerialized) {
          historyEntries.push({
            id: crypto.randomUUID(),
            propertyId: id,
            fieldName: "CustomFields",
            oldValue: oldCfSerialized,
            newValue: newCfSerialized,
            changeReason,
            changedAt: nowIso,
          });
        }

        await this.db
          .delete(propertyFeatures)
          .where(eq(propertyFeatures.propertyId, id));
        if (revalidated.length > 0) {
          await this.db.insert(propertyFeatures).values(
            revalidated.map((f) => ({
              id: crypto.randomUUID(),
              propertyId: id,
              fieldKey: f.fieldKey,
              fieldLabel: f.fieldLabel,
              fieldValue: f.fieldValue,
              valueType: f.valueType,
            })),
          );
        }
      }

      if (historyEntries.length > 0) {
        await this.db
          .update(properties)
          .set(updatedFields)
          .where(and(eq(properties.id, id), isNull(properties.deletedAt)));

        for (const entry of historyEntries) {
          await this.historyWriter(this.db, entry);
        }
        await this.syncPropertyFts(id);
      }
    });

    return this.getPropertyById(id);
  }

  async softDeleteProperty(id: string): Promise<void> {
    const existing = await this.db
      .select({ id: properties.id })
      .from(properties)
      .where(and(eq(properties.id, id), isNull(properties.deletedAt)))
      .limit(1);

    if (existing.length === 0) {
      throw new PropertyError(
        "PROPERTY_NOT_FOUND",
        404,
        "Không tìm thấy hồ sơ bất động sản.",
      );
    }

    const nowIso = new Date().toISOString();
    await this.db
      .update(properties)
      .set({ deletedAt: nowIso, updatedAt: nowIso })
      .where(and(eq(properties.id, id), isNull(properties.deletedAt)));
    await this.syncPropertyFts(id);
  }
}
