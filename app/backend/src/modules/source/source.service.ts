import crypto from "node:crypto";
import { and, desc, eq, isNull, ne, sql } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import type * as schema from "../../core/db/schema.js";
import {
  propertySources,
  type PropertySourceRow,
} from "../../core/db/schema.js";

export const SOURCE_TYPES = [
  "MANUAL",
  "EXCEL_CSV",
  "WEBSITE",
  "API",
  "BROKER",
] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export interface CreateSourceInput {
  name: string;
  sourceType?: SourceType;
  trustScore?: number;
  isActive?: boolean;
  notes?: string;
}

export interface UpdateSourceInput {
  name?: string;
  sourceType?: SourceType;
  trustScore?: number;
  isActive?: boolean;
  notes?: string;
}

export class SourceError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(code: string, statusCode: number, message: string) {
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

export class SourceService {
  constructor(private readonly db: LibSQLDatabase<typeof schema>) {}

  private async assertUniqueActiveName(
    name: string,
    excludeId?: string,
  ): Promise<void> {
    const normalized = name.trim().toLowerCase();
    const conditions = [
      isNull(propertySources.deletedAt),
      sql`LOWER(TRIM(${propertySources.name})) = ${normalized}`,
    ];
    if (excludeId) {
      conditions.push(ne(propertySources.id, excludeId));
    }

    const existing = await this.db
      .select({ id: propertySources.id })
      .from(propertySources)
      .where(and(...conditions))
      .limit(1);

    if (existing.length > 0) {
      throw new SourceError(
        "SOURCE_NAME_ALREADY_EXISTS",
        409,
        "Tên nguồn hàng đã tồn tại. Vui lòng chọn tên khác.",
      );
    }
  }

  async listSources(): Promise<PropertySourceRow[]> {
    return this.db
      .select()
      .from(propertySources)
      .where(isNull(propertySources.deletedAt))
      .orderBy(desc(propertySources.updatedAt));
  }

  async getSourceById(id: string): Promise<PropertySourceRow> {
    const rows = await this.db
      .select()
      .from(propertySources)
      .where(and(eq(propertySources.id, id), isNull(propertySources.deletedAt)))
      .limit(1);

    const source = rows[0];
    if (!source) {
      throw new SourceError(
        "SOURCE_NOT_FOUND",
        404,
        "Không tìm thấy hồ sơ nguồn hàng.",
      );
    }
    return source;
  }

  async createSource(input: CreateSourceInput): Promise<PropertySourceRow> {
    const trimmedName = input.name.trim();
    await this.assertUniqueActiveName(trimmedName);

    const nowIso = new Date().toISOString();
    const id = crypto.randomUUID();

    const newRow = {
      id,
      name: trimmedName,
      sourceType: input.sourceType ?? "MANUAL",
      trustScore: input.trustScore ?? 3,
      isActive: input.isActive ?? true,
      notes: input.notes ?? "",
      createdAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
    };

    try {
      await this.db.insert(propertySources).values(newRow);
    } catch (err: unknown) {
      if (isUniqueConstraintError(err)) {
        throw new SourceError(
          "SOURCE_NAME_ALREADY_EXISTS",
          409,
          "Tên nguồn hàng đã tồn tại. Vui lòng chọn tên khác.",
        );
      }
      throw err;
    }
    return newRow;
  }

  async updateSource(
    id: string,
    input: UpdateSourceInput,
  ): Promise<PropertySourceRow> {
    const existing = await this.getSourceById(id);
    const nextName =
      input.name !== undefined ? input.name.trim() : existing.name;
    await this.assertUniqueActiveName(nextName, id);

    const nowIso = new Date().toISOString();

    const updated = {
      name: nextName,
      sourceType: input.sourceType ?? existing.sourceType,
      trustScore: input.trustScore ?? existing.trustScore,
      isActive: input.isActive ?? existing.isActive,
      notes: input.notes ?? existing.notes,
      updatedAt: nowIso,
    };

    try {
      await this.db
        .update(propertySources)
        .set(updated)
        .where(
          and(eq(propertySources.id, id), isNull(propertySources.deletedAt)),
        );
    } catch (err: unknown) {
      if (isUniqueConstraintError(err)) {
        throw new SourceError(
          "SOURCE_NAME_ALREADY_EXISTS",
          409,
          "Tên nguồn hàng đã tồn tại. Vui lòng chọn tên khác.",
        );
      }
      throw err;
    }

    return {
      ...existing,
      ...updated,
    };
  }

  async softDeleteSource(
    id: string,
  ): Promise<{ id: string; deletedAt: string }> {
    await this.getSourceById(id);
    const nowIso = new Date().toISOString();

    await this.db
      .update(propertySources)
      .set({
        deletedAt: nowIso,
        isActive: false,
        updatedAt: nowIso,
      })
      .where(
        and(eq(propertySources.id, id), isNull(propertySources.deletedAt)),
      );

    return { id, deletedAt: nowIso };
  }
}
