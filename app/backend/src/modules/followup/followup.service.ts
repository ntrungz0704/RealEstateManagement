import type { Client } from "@libsql/client";
import crypto from "node:crypto";
import type {
  AppointmentStatus,
  InteractionType,
  TaskPriority,
  TaskStatus,
} from "./followup.schemas.js";

export class FollowUpServiceError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode: number = 400,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "FollowUpServiceError";
  }
}

export class FollowUpService {
  constructor(private readonly client: Client) {}

  private async assertActiveCustomer(customerId: string): Promise<void> {
    const res = await this.client.execute({
      sql: "SELECT id FROM customers WHERE id = ? AND deleted_at IS NULL",
      args: [customerId],
    });
    if (res.rows.length === 0) {
      throw new FollowUpServiceError(
        "CUSTOMER_NOT_FOUND",
        "Không tìm thấy khách hàng đang hoạt động.",
        404,
      );
    }
  }

  private async assertActiveProperty(propertyId: string): Promise<void> {
    const res = await this.client.execute({
      sql: "SELECT id FROM properties WHERE id = ? AND deleted_at IS NULL",
      args: [propertyId],
    });
    if (res.rows.length === 0) {
      throw new FollowUpServiceError(
        "PROPERTY_NOT_FOUND",
        "Không tìm thấy bất động sản đang hoạt động.",
        404,
      );
    }
  }

  // --- Interactions (OD-05-01: HARD DELETE) ---
  async listInteractions(
    customerId: string,
    params: { page: number; pageSize: number; type?: InteractionType },
  ) {
    const where = ["i.customer_id = ?"];
    const args: unknown[] = [customerId];
    if (params.type) {
      where.push("i.type = ?");
      args.push(params.type);
    }
    const whereClause = where.join(" AND ");
    const offset = (params.page - 1) * params.pageSize;

    const countRes = await this.client.execute({
      sql: `SELECT COUNT(*) AS cnt FROM customer_interactions i WHERE ${whereClause}`,
      args: args as never[],
    });
    const total = Number(countRes.rows[0]?.cnt ?? 0);

    const rowsRes = await this.client.execute({
      sql: `SELECT i.*, p.code AS property_code, p.title AS property_title, p.deleted_at AS property_deleted_at
            FROM customer_interactions i
            LEFT JOIN properties p ON p.id = i.property_id
            WHERE ${whereClause}
            ORDER BY i.occurred_at DESC, i.id ASC
            LIMIT ? OFFSET ?`,
      args: [...args, params.pageSize, offset] as never[],
    });

    return {
      items: rowsRes.rows.map((r) => {
        const row = r as unknown as Record<string, unknown>;
        return {
          id: String(row.id),
          customerId: String(row.customer_id),
          propertyId: row.property_id != null ? String(row.property_id) : null,
          propertyCode:
            row.property_code != null ? String(row.property_code) : null,
          propertyTitle:
            row.property_title != null ? String(row.property_title) : null,
          propertyDeleted: row.property_deleted_at != null,
          type: String(row.type) as InteractionType,
          content: String(row.content),
          occurredAt: String(row.occurred_at),
          createdAt: String(row.created_at),
          updatedAt: String(row.updated_at),
        };
      }),
      total,
      page: params.page,
      pageSize: params.pageSize,
    };
  }

  async createInteraction(
    customerId: string,
    input: {
      type: InteractionType;
      content: string;
      occurredAt?: string;
      propertyId?: string | null;
    },
  ) {
    await this.assertActiveCustomer(customerId);
    if (input.propertyId) {
      await this.assertActiveProperty(input.propertyId);
    }
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const occurredAt = input.occurredAt ?? now;

    await this.client.execute({
      sql: `INSERT INTO customer_interactions (id, customer_id, property_id, type, content, occurred_at, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id,
        customerId,
        input.propertyId ?? null,
        input.type,
        input.content.trim(),
        occurredAt,
        now,
        now,
      ],
    });

    return {
      id,
      customerId,
      propertyId: input.propertyId ?? null,
      type: input.type,
      content: input.content.trim(),
      occurredAt,
      createdAt: now,
      updatedAt: now,
    };
  }

  async updateInteraction(
    customerId: string,
    interactionId: string,
    input: Partial<{
      type: InteractionType;
      content: string;
      occurredAt: string;
      propertyId: string | null;
    }>,
  ) {
    const existingRes = await this.client.execute({
      sql: "SELECT * FROM customer_interactions WHERE id = ? AND customer_id = ?",
      args: [interactionId, customerId],
    });
    if (existingRes.rows.length === 0) {
      throw new FollowUpServiceError(
        "INTERACTION_NOT_FOUND",
        "Không tìm thấy lịch sử tương tác.",
        404,
      );
    }
    if (input.propertyId) {
      await this.assertActiveProperty(input.propertyId);
    }
    const existing = existingRes.rows[0] as unknown as Record<string, unknown>;
    const now = new Date().toISOString();
    const nextType = input.type ?? (String(existing.type) as InteractionType);
    const nextContent =
      input.content !== undefined
        ? input.content.trim()
        : String(existing.content);
    const nextOccurredAt = input.occurredAt ?? String(existing.occurred_at);
    const nextPropertyId =
      input.propertyId !== undefined
        ? input.propertyId
        : existing.property_id != null
          ? String(existing.property_id)
          : null;

    await this.client.execute({
      sql: `UPDATE customer_interactions SET type = ?, content = ?, occurred_at = ?, property_id = ?, updated_at = ?
            WHERE id = ? AND customer_id = ?`,
      args: [
        nextType,
        nextContent,
        nextOccurredAt,
        nextPropertyId,
        now,
        interactionId,
        customerId,
      ],
    });

    return {
      id: interactionId,
      customerId,
      propertyId: nextPropertyId,
      type: nextType,
      content: nextContent,
      occurredAt: nextOccurredAt,
      createdAt: String(existing.created_at),
      updatedAt: now,
    };
  }

  async deleteInteraction(
    customerId: string,
    interactionId: string,
  ): Promise<void> {
    const res = await this.client.execute({
      sql: "DELETE FROM customer_interactions WHERE id = ? AND customer_id = ?",
      args: [interactionId, customerId],
    });
    if (res.rowsAffected === 0) {
      throw new FollowUpServiceError(
        "INTERACTION_NOT_FOUND",
        "Không tìm thấy lịch sử tương tác.",
        404,
      );
    }
  }

  // --- Viewing Appointments (OD-05-02: SCHEDULED, COMPLETED, CANCELLED, NO_SHOW) ---
  async listAppointments(params: {
    page: number;
    pageSize: number;
    status?: AppointmentStatus;
    customerId?: string;
    propertyId?: string;
    from?: string;
    to?: string;
  }) {
    const where: string[] = ["1=1"];
    const args: unknown[] = [];
    if (params.status) {
      where.push("a.status = ?");
      args.push(params.status);
    }
    if (params.customerId) {
      where.push("a.customer_id = ?");
      args.push(params.customerId);
    }
    if (params.propertyId) {
      where.push("a.property_id = ?");
      args.push(params.propertyId);
    }
    if (params.from) {
      where.push("a.scheduled_at >= ?");
      args.push(params.from);
    }
    if (params.to) {
      where.push("a.scheduled_at <= ?");
      args.push(params.to);
    }

    const whereClause = where.join(" AND ");
    const offset = (params.page - 1) * params.pageSize;

    const countRes = await this.client.execute({
      sql: `SELECT COUNT(*) AS cnt FROM viewing_appointments a WHERE ${whereClause}`,
      args: args as never[],
    });
    const total = Number(countRes.rows[0]?.cnt ?? 0);

    const rowsRes = await this.client.execute({
      sql: `SELECT a.*, c.full_name AS customer_name, c.deleted_at AS customer_deleted_at,
                   p.code AS property_code, p.title AS property_title, p.deleted_at AS property_deleted_at
            FROM viewing_appointments a
            LEFT JOIN customers c ON c.id = a.customer_id
            LEFT JOIN properties p ON p.id = a.property_id
            WHERE ${whereClause}
            ORDER BY a.scheduled_at ASC, a.id ASC
            LIMIT ? OFFSET ?`,
      args: [...args, params.pageSize, offset] as never[],
    });

    return {
      items: rowsRes.rows.map((r) => {
        const row = r as unknown as Record<string, unknown>;
        return {
          id: String(row.id),
          customerId: String(row.customer_id),
          customerName:
            row.customer_name != null ? String(row.customer_name) : null,
          customerDeleted: row.customer_deleted_at != null,
          propertyId: String(row.property_id),
          propertyCode:
            row.property_code != null ? String(row.property_code) : null,
          propertyTitle:
            row.property_title != null ? String(row.property_title) : null,
          propertyDeleted: row.property_deleted_at != null,
          scheduledAt: String(row.scheduled_at),
          status: String(row.status) as AppointmentStatus,
          notes: row.notes != null ? String(row.notes) : null,
          createdAt: String(row.created_at),
          updatedAt: String(row.updated_at),
        };
      }),
      total,
      page: params.page,
      pageSize: params.pageSize,
    };
  }

  async createAppointment(input: {
    customerId: string;
    propertyId: string;
    scheduledAt: string;
    notes?: string | null;
  }) {
    await this.assertActiveCustomer(input.customerId);
    await this.assertActiveProperty(input.propertyId);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    await this.client.execute({
      sql: `INSERT INTO viewing_appointments (id, customer_id, property_id, scheduled_at, status, notes, created_at, updated_at)
            VALUES (?, ?, ?, ?, 'SCHEDULED', ?, ?, ?)`,
      args: [
        id,
        input.customerId,
        input.propertyId,
        input.scheduledAt,
        input.notes ?? null,
        now,
        now,
      ],
    });

    return this.getAppointmentById(id);
  }

  async getAppointmentById(id: string) {
    const res = await this.client.execute({
      sql: `SELECT a.*, c.full_name AS customer_name, c.deleted_at AS customer_deleted_at,
                   p.code AS property_code, p.title AS property_title, p.deleted_at AS property_deleted_at
            FROM viewing_appointments a
            LEFT JOIN customers c ON c.id = a.customer_id
            LEFT JOIN properties p ON p.id = a.property_id
            WHERE a.id = ?`,
      args: [id],
    });
    if (res.rows.length === 0) {
      throw new FollowUpServiceError(
        "APPOINTMENT_NOT_FOUND",
        "Không tìm thấy lịch hẹn xem nhà.",
        404,
      );
    }
    const row = res.rows[0] as unknown as Record<string, unknown>;
    return {
      id: String(row.id),
      customerId: String(row.customer_id),
      customerName:
        row.customer_name != null ? String(row.customer_name) : null,
      customerDeleted: row.customer_deleted_at != null,
      propertyId: String(row.property_id),
      propertyCode:
        row.property_code != null ? String(row.property_code) : null,
      propertyTitle:
        row.property_title != null ? String(row.property_title) : null,
      propertyDeleted: row.property_deleted_at != null,
      scheduledAt: String(row.scheduled_at),
      status: String(row.status) as AppointmentStatus,
      notes: row.notes != null ? String(row.notes) : null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  async updateAppointment(
    id: string,
    input: Partial<{
      scheduledAt: string;
      status: AppointmentStatus;
      notes: string | null;
    }>,
  ) {
    const existing = await this.getAppointmentById(id);
    const now = new Date().toISOString();
    const nextScheduledAt = input.scheduledAt ?? existing.scheduledAt;
    const nextStatus = input.status ?? existing.status;
    const nextNotes = input.notes !== undefined ? input.notes : existing.notes;

    await this.client.execute({
      sql: "UPDATE viewing_appointments SET scheduled_at = ?, status = ?, notes = ?, updated_at = ? WHERE id = ?",
      args: [nextScheduledAt, nextStatus, nextNotes, now, id],
    });

    return this.getAppointmentById(id);
  }

  async deleteAppointment(id: string): Promise<void> {
    const res = await this.client.execute({
      sql: "DELETE FROM viewing_appointments WHERE id = ?",
      args: [id],
    });
    if (res.rowsAffected === 0) {
      throw new FollowUpServiceError(
        "APPOINTMENT_NOT_FOUND",
        "Không tìm thấy lịch hẹn xem nhà.",
        404,
      );
    }
  }

  // --- CRM Tasks (OD-05-03: customerId REQUIRED, OD-05-04: no auto-interaction) ---
  async listTasks(params: {
    page: number;
    pageSize: number;
    status?: TaskStatus;
    priority?: TaskPriority;
    customerId?: string;
    overdueOnly?: boolean;
    dueTodayOnly?: boolean;
  }) {
    const where: string[] = ["1=1"];
    const args: unknown[] = [];
    if (params.status) {
      where.push("t.status = ?");
      args.push(params.status);
    }
    if (params.priority) {
      where.push("t.priority = ?");
      args.push(params.priority);
    }
    if (params.customerId) {
      where.push("t.customer_id = ?");
      args.push(params.customerId);
    }
    if (params.overdueOnly) {
      where.push("t.status = 'OPEN' AND t.due_at IS NOT NULL AND t.due_at < ?");
      args.push(new Date().toISOString());
    }
    if (params.dueTodayOnly) {
      const todayPrefix = new Date().toISOString().slice(0, 10);
      where.push("t.due_at LIKE ?");
      args.push(`${todayPrefix}%`);
    }

    const whereClause = where.join(" AND ");
    const offset = (params.page - 1) * params.pageSize;

    const countRes = await this.client.execute({
      sql: `SELECT COUNT(*) AS cnt FROM crm_tasks t WHERE ${whereClause}`,
      args: args as never[],
    });
    const total = Number(countRes.rows[0]?.cnt ?? 0);

    const rowsRes = await this.client.execute({
      sql: `SELECT t.*, c.full_name AS customer_name, c.deleted_at AS customer_deleted_at,
                   p.code AS property_code, p.title AS property_title, p.deleted_at AS property_deleted_at
            FROM crm_tasks t
            LEFT JOIN customers c ON c.id = t.customer_id
            LEFT JOIN properties p ON p.id = t.property_id
            WHERE ${whereClause}
            ORDER BY CASE WHEN t.due_at IS NULL THEN 1 ELSE 0 END ASC, t.due_at ASC, t.id ASC
            LIMIT ? OFFSET ?`,
      args: [...args, params.pageSize, offset] as never[],
    });

    return {
      items: rowsRes.rows.map((r) => {
        const row = r as unknown as Record<string, unknown>;
        return {
          id: String(row.id),
          customerId: String(row.customer_id),
          customerName:
            row.customer_name != null ? String(row.customer_name) : null,
          customerDeleted: row.customer_deleted_at != null,
          propertyId: row.property_id != null ? String(row.property_id) : null,
          propertyCode:
            row.property_code != null ? String(row.property_code) : null,
          propertyTitle:
            row.property_title != null ? String(row.property_title) : null,
          propertyDeleted: row.property_deleted_at != null,
          title: String(row.title),
          description: row.description != null ? String(row.description) : null,
          dueAt: row.due_at != null ? String(row.due_at) : null,
          status: String(row.status) as TaskStatus,
          priority: String(row.priority) as TaskPriority,
          completedAt:
            row.completed_at != null ? String(row.completed_at) : null,
          createdAt: String(row.created_at),
          updatedAt: String(row.updated_at),
        };
      }),
      total,
      page: params.page,
      pageSize: params.pageSize,
    };
  }

  async createTask(input: {
    title: string;
    customerId: string;
    description?: string | null;
    propertyId?: string | null;
    dueAt?: string | null;
    priority: TaskPriority;
  }) {
    await this.assertActiveCustomer(input.customerId);
    if (input.propertyId) {
      await this.assertActiveProperty(input.propertyId);
    }
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    await this.client.execute({
      sql: `INSERT INTO crm_tasks (id, customer_id, property_id, title, description, due_at, status, priority, completed_at, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, 'OPEN', ?, NULL, ?, ?)`,
      args: [
        id,
        input.customerId,
        input.propertyId ?? null,
        input.title.trim(),
        input.description ?? null,
        input.dueAt ?? null,
        input.priority,
        now,
        now,
      ],
    });

    return this.getTaskById(id);
  }

  async getTaskById(id: string) {
    const res = await this.client.execute({
      sql: `SELECT t.*, c.full_name AS customer_name, c.deleted_at AS customer_deleted_at,
                   p.code AS property_code, p.title AS property_title, p.deleted_at AS property_deleted_at
            FROM crm_tasks t
            LEFT JOIN customers c ON c.id = t.customer_id
            LEFT JOIN properties p ON p.id = t.property_id
            WHERE t.id = ?`,
      args: [id],
    });
    if (res.rows.length === 0) {
      throw new FollowUpServiceError(
        "TASK_NOT_FOUND",
        "Không tìm thấy công việc.",
        404,
      );
    }
    const row = res.rows[0] as unknown as Record<string, unknown>;
    return {
      id: String(row.id),
      customerId: String(row.customer_id),
      customerName:
        row.customer_name != null ? String(row.customer_name) : null,
      customerDeleted: row.customer_deleted_at != null,
      propertyId: row.property_id != null ? String(row.property_id) : null,
      propertyCode:
        row.property_code != null ? String(row.property_code) : null,
      propertyTitle:
        row.property_title != null ? String(row.property_title) : null,
      propertyDeleted: row.property_deleted_at != null,
      title: String(row.title),
      description: row.description != null ? String(row.description) : null,
      dueAt: row.due_at != null ? String(row.due_at) : null,
      status: String(row.status) as TaskStatus,
      priority: String(row.priority) as TaskPriority,
      completedAt: row.completed_at != null ? String(row.completed_at) : null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  async updateTask(
    id: string,
    input: Partial<{
      title: string;
      description: string | null;
      dueAt: string | null;
      status: TaskStatus;
      priority: TaskPriority;
      customerId: string;
      propertyId: string | null;
    }>,
  ) {
    const existing = await this.getTaskById(id);
    if (input.customerId) {
      await this.assertActiveCustomer(input.customerId);
    }
    if (input.propertyId) {
      await this.assertActiveProperty(input.propertyId);
    }
    const now = new Date().toISOString();
    const nextStatus = input.status ?? existing.status;
    let nextCompletedAt = existing.completedAt;
    if (input.status === "DONE" && existing.status !== "DONE") {
      nextCompletedAt = now;
    } else if (input.status === "OPEN") {
      nextCompletedAt = null;
    }

    await this.client.execute({
      sql: `UPDATE crm_tasks SET
        customer_id = ?, property_id = ?, title = ?, description = ?, due_at = ?,
        status = ?, priority = ?, completed_at = ?, updated_at = ?
        WHERE id = ?`,
      args: [
        input.customerId ?? existing.customerId,
        input.propertyId !== undefined ? input.propertyId : existing.propertyId,
        input.title !== undefined ? input.title.trim() : existing.title,
        input.description !== undefined
          ? input.description
          : existing.description,
        input.dueAt !== undefined ? input.dueAt : existing.dueAt,
        nextStatus,
        input.priority ?? existing.priority,
        nextCompletedAt,
        now,
        id,
      ],
    });

    return this.getTaskById(id);
  }

  async deleteTask(id: string): Promise<void> {
    const res = await this.client.execute({
      sql: "DELETE FROM crm_tasks WHERE id = ?",
      args: [id],
    });
    if (res.rowsAffected === 0) {
      throw new FollowUpServiceError(
        "TASK_NOT_FOUND",
        "Không tìm thấy công việc.",
        404,
      );
    }
  }
}
