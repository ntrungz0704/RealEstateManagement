import type { Client } from "@libsql/client";
import crypto from "node:crypto";
import {
  normalizeCustomerEmail,
  normalizeVietnamPhone,
  type CustomerPipelineStage,
  type CustomerPropertyStatus,
  type CustomerSourceTag,
} from "./customer.schemas.js";

export class CustomerServiceError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode: number = 400,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "CustomerServiceError";
  }
}

export interface CustomerRecord {
  id: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  sourceTag: CustomerSourceTag;
  pipelineStage: CustomerPipelineStage;
  budgetMinVnd: number | null;
  budgetMaxVnd: number | null;
  preferredPropertyType: string | null;
  preferredAreaMinSqm: number | null;
  preferredAreaMaxSqm: number | null;
  preferredLocation: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface CustomerPropertyLinkItem {
  id: string;
  customerId: string;
  propertyId: string;
  propertyCode: string | null;
  propertyTitle: string | null;
  propertyDeleted: boolean;
  status: CustomerPropertyStatus;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerDetail extends CustomerRecord {
  linkedProperties: CustomerPropertyLinkItem[];
}

function mapCustomerRow(row: Record<string, unknown>): CustomerRecord {
  return {
    id: String(row.id),
    fullName: String(row.full_name),
    phone: row.phone != null ? String(row.phone) : null,
    email: row.email != null ? String(row.email) : null,
    sourceTag: String(row.source_tag) as CustomerSourceTag,
    pipelineStage: String(row.pipeline_stage) as CustomerPipelineStage,
    budgetMinVnd:
      row.budget_min_vnd != null ? Number(row.budget_min_vnd) : null,
    budgetMaxVnd:
      row.budget_max_vnd != null ? Number(row.budget_max_vnd) : null,
    preferredPropertyType:
      row.preferred_property_type != null
        ? String(row.preferred_property_type)
        : null,
    preferredAreaMinSqm:
      row.preferred_area_min_sqm != null
        ? Number(row.preferred_area_min_sqm)
        : null,
    preferredAreaMaxSqm:
      row.preferred_area_max_sqm != null
        ? Number(row.preferred_area_max_sqm)
        : null,
    preferredLocation:
      row.preferred_location != null ? String(row.preferred_location) : null,
    notes: row.notes != null ? String(row.notes) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    deletedAt: row.deleted_at != null ? String(row.deleted_at) : null,
  };
}

function isUniqueConstraintError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes("SQLITE_CONSTRAINT_UNIQUE") ||
    msg.includes("UNIQUE constraint failed")
  );
}

const SORT_COLUMN_MAP: Record<"updatedAt" | "createdAt" | "fullName", string> =
  {
    updatedAt: "updated_at",
    createdAt: "created_at",
    fullName: "full_name",
  };

export class CustomerService {
  constructor(private readonly client: Client) {}

  async list(params: {
    page: number;
    pageSize: number;
    q?: string;
    pipelineStage?: CustomerPipelineStage;
    sourceTag?: CustomerSourceTag;
    sortBy: "updatedAt" | "createdAt" | "fullName";
    sortDir: "asc" | "desc";
  }): Promise<{
    items: CustomerRecord[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    const where: string[] = ["deleted_at IS NULL"];
    const args: unknown[] = [];

    if (params.q && params.q.trim().length > 0) {
      const pattern = `%${params.q.trim()}%`;
      where.push("(full_name LIKE ? OR phone LIKE ? OR email LIKE ?)");
      args.push(pattern, pattern, pattern);
    }
    if (params.pipelineStage) {
      where.push("pipeline_stage = ?");
      args.push(params.pipelineStage);
    }
    if (params.sourceTag) {
      where.push("source_tag = ?");
      args.push(params.sourceTag);
    }

    const whereClause = where.join(" AND ");
    const sortCol = SORT_COLUMN_MAP[params.sortBy] ?? "updated_at";
    const sortDir = params.sortDir === "asc" ? "ASC" : "DESC";
    const offset = (params.page - 1) * params.pageSize;

    const countRes = await this.client.execute({
      sql: `SELECT COUNT(*) AS cnt FROM customers WHERE ${whereClause}`,
      args: args as never[],
    });
    const total = Number(countRes.rows[0]?.cnt ?? 0);

    const rowsRes = await this.client.execute({
      sql: `SELECT * FROM customers WHERE ${whereClause} ORDER BY ${sortCol} ${sortDir}, id ASC LIMIT ? OFFSET ?`,
      args: [...args, params.pageSize, offset] as never[],
    });

    return {
      items: rowsRes.rows.map((r) =>
        mapCustomerRow(r as unknown as Record<string, unknown>),
      ),
      total,
      page: params.page,
      pageSize: params.pageSize,
    };
  }

  async create(input: {
    fullName: string;
    phone?: string | null;
    email?: string | null;
    sourceTag?: CustomerSourceTag;
    pipelineStage?: CustomerPipelineStage;
    budgetMinVnd?: number | null;
    budgetMaxVnd?: number | null;
    preferredPropertyType?: string | null;
    preferredAreaMinSqm?: number | null;
    preferredAreaMaxSqm?: number | null;
    preferredLocation?: string | null;
    notes?: string | null;
  }): Promise<CustomerRecord> {
    let phone: string | null = null;
    let email: string | null = null;
    try {
      phone = normalizeVietnamPhone(input.phone);
      email = normalizeCustomerEmail(input.email);
    } catch (err) {
      throw new CustomerServiceError(
        "VALIDATION_ERROR",
        err instanceof Error ? err.message : "Dữ liệu không hợp lệ.",
        400,
        { cause: err },
      );
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    try {
      await this.client.execute({
        sql: `INSERT INTO customers (
          id, full_name, phone, email, source_tag, pipeline_stage,
          budget_min_vnd, budget_max_vnd, preferred_property_type,
          preferred_area_min_sqm, preferred_area_max_sqm, preferred_location,
          notes, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        args: [
          id,
          input.fullName.trim(),
          phone,
          email,
          input.sourceTag ?? "MANUAL",
          input.pipelineStage ?? "NEW_LEAD",
          input.budgetMinVnd ?? null,
          input.budgetMaxVnd ?? null,
          input.preferredPropertyType ?? null,
          input.preferredAreaMinSqm ?? null,
          input.preferredAreaMaxSqm ?? null,
          input.preferredLocation ?? null,
          input.notes ?? null,
          now,
          now,
        ],
      });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new CustomerServiceError(
          "DUPLICATE_CUSTOMER",
          "Số điện thoại hoặc email đã tồn tại ở một khách hàng đang hoạt động.",
          409,
          { cause: err },
        );
      }
      throw err;
    }

    const created = await this.getById(id);
    return created;
  }

  async getById(id: string): Promise<CustomerDetail> {
    const res = await this.client.execute({
      sql: "SELECT * FROM customers WHERE id = ? AND deleted_at IS NULL",
      args: [id],
    });
    if (res.rows.length === 0) {
      throw new CustomerServiceError(
        "CUSTOMER_NOT_FOUND",
        "Không tìm thấy khách hàng.",
        404,
      );
    }
    const customer = mapCustomerRow(
      res.rows[0] as unknown as Record<string, unknown>,
    );

    const linksRes = await this.client.execute({
      sql: `SELECT l.*, p.code AS property_code, p.title AS property_title, p.deleted_at AS property_deleted_at
            FROM customer_property_links l
            LEFT JOIN properties p ON p.id = l.property_id
            WHERE l.customer_id = ?
            ORDER BY l.updated_at DESC, l.id ASC`,
      args: [id],
    });

    const linkedProperties: CustomerPropertyLinkItem[] = linksRes.rows.map(
      (r) => {
        const row = r as unknown as Record<string, unknown>;
        return {
          id: String(row.id),
          customerId: String(row.customer_id),
          propertyId: String(row.property_id),
          propertyCode:
            row.property_code != null ? String(row.property_code) : null,
          propertyTitle:
            row.property_title != null ? String(row.property_title) : null,
          propertyDeleted: row.property_deleted_at != null,
          status: String(row.status) as CustomerPropertyStatus,
          notes: row.notes != null ? String(row.notes) : null,
          createdAt: String(row.created_at),
          updatedAt: String(row.updated_at),
        };
      },
    );

    return { ...customer, linkedProperties };
  }

  async update(
    id: string,
    input: Partial<{
      fullName: string;
      phone: string | null;
      email: string | null;
      sourceTag: CustomerSourceTag;
      pipelineStage: CustomerPipelineStage;
      budgetMinVnd: number | null;
      budgetMaxVnd: number | null;
      preferredPropertyType: string | null;
      preferredAreaMinSqm: number | null;
      preferredAreaMaxSqm: number | null;
      preferredLocation: string | null;
      notes: string | null;
    }>,
  ): Promise<CustomerDetail> {
    const existing = await this.getById(id);

    let nextPhone = existing.phone;
    let nextEmail = existing.email;
    try {
      if (input.phone !== undefined) {
        nextPhone = normalizeVietnamPhone(input.phone);
      }
      if (input.email !== undefined) {
        nextEmail = normalizeCustomerEmail(input.email);
      }
    } catch (err) {
      throw new CustomerServiceError(
        "VALIDATION_ERROR",
        err instanceof Error ? err.message : "Dữ liệu không hợp lệ.",
        400,
        { cause: err },
      );
    }

    const nextBudgetMin =
      input.budgetMinVnd !== undefined
        ? input.budgetMinVnd
        : existing.budgetMinVnd;
    const nextBudgetMax =
      input.budgetMaxVnd !== undefined
        ? input.budgetMaxVnd
        : existing.budgetMaxVnd;
    if (
      nextBudgetMin != null &&
      nextBudgetMax != null &&
      nextBudgetMax < nextBudgetMin
    ) {
      throw new CustomerServiceError(
        "VALIDATION_ERROR",
        "Ngân sách tối đa không được nhỏ hơn ngân sách tối thiểu.",
        400,
      );
    }

    const nextAreaMin =
      input.preferredAreaMinSqm !== undefined
        ? input.preferredAreaMinSqm
        : existing.preferredAreaMinSqm;
    const nextAreaMax =
      input.preferredAreaMaxSqm !== undefined
        ? input.preferredAreaMaxSqm
        : existing.preferredAreaMaxSqm;
    if (
      nextAreaMin != null &&
      nextAreaMax != null &&
      nextAreaMax < nextAreaMin
    ) {
      throw new CustomerServiceError(
        "VALIDATION_ERROR",
        "Diện tích tối đa không được nhỏ hơn diện tích tối thiểu.",
        400,
      );
    }

    const now = new Date().toISOString();
    try {
      await this.client.execute({
        sql: `UPDATE customers SET
          full_name = ?,
          phone = ?,
          email = ?,
          source_tag = ?,
          pipeline_stage = ?,
          budget_min_vnd = ?,
          budget_max_vnd = ?,
          preferred_property_type = ?,
          preferred_area_min_sqm = ?,
          preferred_area_max_sqm = ?,
          preferred_location = ?,
          notes = ?,
          updated_at = ?
        WHERE id = ? AND deleted_at IS NULL`,
        args: [
          input.fullName !== undefined
            ? input.fullName.trim()
            : existing.fullName,
          nextPhone,
          nextEmail,
          input.sourceTag ?? existing.sourceTag,
          input.pipelineStage ?? existing.pipelineStage,
          nextBudgetMin,
          nextBudgetMax,
          input.preferredPropertyType !== undefined
            ? input.preferredPropertyType
            : existing.preferredPropertyType,
          nextAreaMin,
          nextAreaMax,
          input.preferredLocation !== undefined
            ? input.preferredLocation
            : existing.preferredLocation,
          input.notes !== undefined ? input.notes : existing.notes,
          now,
          id,
        ],
      });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new CustomerServiceError(
          "DUPLICATE_CUSTOMER",
          "Số điện thoại hoặc email đã tồn tại ở một khách hàng đang hoạt động.",
          409,
          { cause: err },
        );
      }
      throw err;
    }

    return this.getById(id);
  }

  async softDelete(id: string): Promise<void> {
    const now = new Date().toISOString();
    const res = await this.client.execute({
      sql: "UPDATE customers SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL",
      args: [now, now, id],
    });
    if (res.rowsAffected === 0) {
      throw new CustomerServiceError(
        "CUSTOMER_NOT_FOUND",
        "Không tìm thấy khách hàng.",
        404,
      );
    }
  }

  async linkProperty(
    customerId: string,
    propertyId: string,
    input: { status: CustomerPropertyStatus; notes?: string | null },
  ): Promise<CustomerPropertyLinkItem> {
    await this.getById(customerId);
    const propRes = await this.client.execute({
      sql: "SELECT id, code AS property_code, title FROM properties WHERE id = ? AND deleted_at IS NULL",
      args: [propertyId],
    });
    if (propRes.rows.length === 0) {
      throw new CustomerServiceError(
        "PROPERTY_NOT_FOUND",
        "Không tìm thấy bất động sản.",
        404,
      );
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    try {
      await this.client.execute({
        sql: `INSERT INTO customer_property_links (id, customer_id, property_id, status, notes, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: [
          id,
          customerId,
          propertyId,
          input.status,
          input.notes ?? null,
          now,
          now,
        ],
      });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new CustomerServiceError(
          "DUPLICATE_LINK",
          "Khách hàng đã được liên kết với bất động sản này.",
          409,
          { cause: err },
        );
      }
      throw err;
    }

    const prop = propRes.rows[0] as unknown as Record<string, unknown>;
    return {
      id,
      customerId,
      propertyId,
      propertyCode:
        prop.property_code != null ? String(prop.property_code) : null,
      propertyTitle: prop.title != null ? String(prop.title) : null,
      propertyDeleted: false,
      status: input.status,
      notes: input.notes ?? null,
      createdAt: now,
      updatedAt: now,
    };
  }

  async updatePropertyLink(
    customerId: string,
    propertyId: string,
    input: { status?: CustomerPropertyStatus; notes?: string | null },
  ): Promise<CustomerPropertyLinkItem> {
    await this.getById(customerId);
    const existingRes = await this.client.execute({
      sql: `SELECT l.*, p.code AS property_code, p.title AS property_title, p.deleted_at AS property_deleted_at
            FROM customer_property_links l
            LEFT JOIN properties p ON p.id = l.property_id
            WHERE l.customer_id = ? AND l.property_id = ?`,
      args: [customerId, propertyId],
    });
    if (existingRes.rows.length === 0) {
      throw new CustomerServiceError(
        "LINK_NOT_FOUND",
        "Không tìm thấy liên kết giữa khách hàng và bất động sản.",
        404,
      );
    }
    const existing = existingRes.rows[0] as unknown as Record<string, unknown>;
    const nextStatus =
      input.status ?? (String(existing.status) as CustomerPropertyStatus);
    const nextNotes =
      input.notes !== undefined
        ? input.notes
        : existing.notes != null
          ? String(existing.notes)
          : null;
    const now = new Date().toISOString();

    await this.client.execute({
      sql: "UPDATE customer_property_links SET status = ?, notes = ?, updated_at = ? WHERE customer_id = ? AND property_id = ?",
      args: [nextStatus, nextNotes, now, customerId, propertyId],
    });

    return {
      id: String(existing.id),
      customerId,
      propertyId,
      propertyCode:
        existing.property_code != null ? String(existing.property_code) : null,
      propertyTitle:
        existing.property_title != null
          ? String(existing.property_title)
          : null,
      propertyDeleted: existing.property_deleted_at != null,
      status: nextStatus,
      notes: nextNotes,
      createdAt: String(existing.created_at),
      updatedAt: now,
    };
  }

  async unlinkProperty(customerId: string, propertyId: string): Promise<void> {
    await this.getById(customerId);
    const res = await this.client.execute({
      sql: "DELETE FROM customer_property_links WHERE customer_id = ? AND property_id = ?",
      args: [customerId, propertyId],
    });
    if (res.rowsAffected === 0) {
      throw new CustomerServiceError(
        "LINK_NOT_FOUND",
        "Không tìm thấy liên kết giữa khách hàng và bất động sản.",
        404,
      );
    }
  }
}
