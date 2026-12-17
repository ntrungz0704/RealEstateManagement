import crypto from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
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

export class SourceService {
  constructor(private readonly db: LibSQLDatabase<typeof schema>) {}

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
    const nowIso = new Date().toISOString();
    const id = crypto.randomUUID();

    const newRow = {
      id,
      name: input.name,
      sourceType: input.sourceType ?? "MANUAL",
      trustScore: input.trustScore ?? 3,
      isActive: input.isActive ?? true,
      notes: input.notes ?? "",
      createdAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
    };

    await this.db.insert(propertySources).values(newRow);
    return newRow;
  }

  async updateSource(
    id: string,
    input: UpdateSourceInput,
  ): Promise<PropertySourceRow> {
    const existing = await this.getSourceById(id);
    const nowIso = new Date().toISOString();

    const updated = {
      name: input.name ?? existing.name,
      sourceType: input.sourceType ?? existing.sourceType,
      trustScore: input.trustScore ?? existing.trustScore,
      isActive: input.isActive ?? existing.isActive,
      notes: input.notes ?? existing.notes,
      updatedAt: nowIso,
    };

    await this.db
      .update(propertySources)
      .set(updated)
      .where(
        and(eq(propertySources.id, id), isNull(propertySources.deletedAt)),
      );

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
