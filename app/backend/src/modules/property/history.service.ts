import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import type * as schema from "../../core/db/schema.js";
import {
  properties,
  propertyHistory,
  type PropertyHistoryRow,
} from "../../core/db/schema.js";
import { PropertyError } from "./property.service.js";

export interface PublicPropertyHistoryDto {
  id: string;
  propertyId: string;
  fieldName: string;
  oldValue: string | null;
  newValue: string | null;
  changeReason: string | null;
  changedAt: string;
}

function toPublicHistoryDto(row: PropertyHistoryRow): PublicPropertyHistoryDto {
  return {
    id: row.id,
    propertyId: row.propertyId,
    fieldName: row.fieldName,
    oldValue: row.oldValue,
    newValue: row.newValue,
    changeReason: row.changeReason,
    changedAt: row.changedAt,
  };
}

export class HistoryService {
  constructor(private readonly db: LibSQLDatabase<typeof schema>) {}

  async listPropertyHistory(propertyId: string, page = 1, pageSize = 20) {
    const propRows = await this.db
      .select({ id: properties.id })
      .from(properties)
      .where(and(eq(properties.id, propertyId), isNull(properties.deletedAt)))
      .limit(1);

    if (propRows.length === 0) {
      throw new PropertyError(
        "PROPERTY_NOT_FOUND",
        404,
        "Không tìm thấy hồ sơ bất động sản.",
      );
    }

    const safePage = Math.max(1, page);
    const safePageSize = Math.min(100, Math.max(1, pageSize));
    const offset = (safePage - 1) * safePageSize;

    const countRes = await this.db
      .select({ total: sql<number>`COUNT(*)` })
      .from(propertyHistory)
      .where(eq(propertyHistory.propertyId, propertyId));
    const total = Number(countRes[0]?.total ?? 0);

    const rows = await this.db
      .select()
      .from(propertyHistory)
      .where(eq(propertyHistory.propertyId, propertyId))
      .orderBy(desc(propertyHistory.changedAt), desc(propertyHistory.id))
      .limit(safePageSize)
      .offset(offset);

    return {
      items: rows.map(toPublicHistoryDto),
      pagination: {
        page: safePage,
        pageSize: safePageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / safePageSize)),
      },
    };
  }
}
