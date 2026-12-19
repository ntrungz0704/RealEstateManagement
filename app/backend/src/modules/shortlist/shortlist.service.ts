import { randomUUID } from "node:crypto";
import type { Client } from "@libsql/client";

export class ShortlistServiceError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ShortlistServiceError";
  }
}

export interface ShortlistItemDto {
  id: string;
  propertyId: string;
  note: string | null;
  createdAt: string;
  updatedAt: string;
  propertyCode: string | null;
  propertyTitle: string | null;
  transactionType: string | null;
  propertyTypeCode: string | null;
  price: number | null;
  area: number | null;
  availabilityStatus: string | null;
  propertyDeleted: boolean;
  propertyMissing: boolean;
}

export function normalizeShortlistNote(
  note: string | null | undefined,
): string | null {
  if (note === undefined || note === null) {
    return null;
  }
  const trimmed = note.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length > 500) {
    throw new ShortlistServiceError(
      400,
      "VALIDATION_ERROR",
      "Ghi chú tối đa 500 ký tự.",
    );
  }
  return trimmed;
}

function isUniqueConstraintError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const msg = "message" in err ? String((err as { message: unknown }).message) : "";
  const code = "code" in err ? String((err as { code: unknown }).code) : "";
  return (
    code === "SQLITE_CONSTRAINT_UNIQUE" ||
    code === "SQLITE_CONSTRAINT" ||
    msg.includes("UNIQUE constraint failed: shortlist_items.property_id")
  );
}

export class ShortlistService {
  constructor(private readonly client: Client) {}

  async list(): Promise<ShortlistItemDto[]> {
    const res = await this.client.execute(
      `SELECT
         s.id,
         s.property_id,
         s.note,
         s.created_at,
         s.updated_at,
         p.id AS joined_property_id,
         p.code AS property_code,
         p.title AS property_title,
         p.transaction_type,
         p.property_type_code,
         p.price_vnd AS price,
         p.area_sqm AS area,
         p.availability_status,
         p.deleted_at AS property_deleted_at
       FROM shortlist_items s
       LEFT JOIN properties p ON p.id = s.property_id
       ORDER BY s.created_at DESC, s.id ASC`,
    );

    return res.rows.map((r) => {
      const row = r as unknown as Record<string, unknown>;
      const propertyMissing = row.joined_property_id == null;
      const propertyDeleted = !propertyMissing && row.property_deleted_at != null;
      return {
        id: String(row.id),
        propertyId: String(row.property_id),
        note: row.note != null ? String(row.note) : null,
        createdAt: String(row.created_at),
        updatedAt: String(row.updated_at),
        propertyCode:
          row.property_code != null ? String(row.property_code) : null,
        propertyTitle:
          row.property_title != null ? String(row.property_title) : null,
        transactionType:
          row.transaction_type != null ? String(row.transaction_type) : null,
        propertyTypeCode:
          row.property_type_code != null ? String(row.property_type_code) : null,
        price: row.price != null ? Number(row.price) : null,
        area: row.area != null ? Number(row.area) : null,
        availabilityStatus:
          row.availability_status != null
            ? String(row.availability_status)
            : null,
        propertyDeleted,
        propertyMissing,
      };
    });
  }

  async add(
    propertyId: string,
    rawNote?: string | null,
  ): Promise<ShortlistItemDto> {
    const note = normalizeShortlistNote(rawNote);

    const propRes = await this.client.execute({
      sql: "SELECT id, deleted_at FROM properties WHERE id = ?",
      args: [propertyId],
    });
    const prop = propRes.rows[0] as unknown as
      | Record<string, unknown>
      | undefined;
    if (!prop || prop.deleted_at != null) {
      throw new ShortlistServiceError(
        404,
        "PROPERTY_NOT_FOUND",
        "Không tìm thấy bất động sản hoặc bất động sản đã bị xóa.",
      );
    }

    const id = randomUUID();
    const now = new Date().toISOString();

    try {
      await this.client.execute({
        sql: `INSERT INTO shortlist_items (id, property_id, note, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?)`,
        args: [id, propertyId, note, now, now],
      });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new ShortlistServiceError(
          409,
          "SHORTLIST_ITEM_EXISTS",
          "Bất động sản đã nằm trong danh sách Shortlist.",
        );
      }
      throw err;
    }

    const items = await this.list();
    const created = items.find((item) => item.propertyId === propertyId);
    if (!created) {
      throw new ShortlistServiceError(
        500,
        "INTERNAL_ERROR",
        "Không thể đọc lại mục Shortlist vừa tạo.",
      );
    }
    return created;
  }

  async updateNote(
    propertyId: string,
    rawNote: string | null,
  ): Promise<ShortlistItemDto> {
    const note = normalizeShortlistNote(rawNote);
    const now = new Date().toISOString();

    const res = await this.client.execute({
      sql: `UPDATE shortlist_items
            SET note = ?, updated_at = ?
            WHERE property_id = ?`,
      args: [note, now, propertyId],
    });

    if (res.rowsAffected === 0) {
      throw new ShortlistServiceError(
        404,
        "SHORTLIST_ITEM_NOT_FOUND",
        "Không tìm thấy bất động sản trong Shortlist.",
      );
    }

    const items = await this.list();
    const updated = items.find((item) => item.propertyId === propertyId);
    if (!updated) {
      throw new ShortlistServiceError(
        404,
        "SHORTLIST_ITEM_NOT_FOUND",
        "Không tìm thấy bất động sản trong Shortlist.",
      );
    }
    return updated;
  }

  async remove(propertyId: string): Promise<void> {
    const res = await this.client.execute({
      sql: "DELETE FROM shortlist_items WHERE property_id = ?",
      args: [propertyId],
    });
    if (res.rowsAffected === 0) {
      throw new ShortlistServiceError(
        404,
        "SHORTLIST_ITEM_NOT_FOUND",
        "Không tìm thấy bất động sản trong Shortlist.",
      );
    }
  }
}