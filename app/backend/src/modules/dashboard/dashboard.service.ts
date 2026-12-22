import type { Client } from "@libsql/client";
import type { FinanceService } from "../finance/finance.service.js";

export type DashboardFinanceSummary = Awaited<
  ReturnType<FinanceService["getCashflowSummary"]>
>;

export interface DashboardSummary {
  kpis: {
    activeProperties: number;
    activeCustomers: number;
    todayAppointments: number;
    overdueTasks: number;
  };
  propertyByAvailability: Array<{ status: string; count: number }>;
  upcomingAppointments: Array<{
    id: string;
    customerId: string;
    customerName: string | null;
    customerDeleted: boolean;
    propertyId: string;
    propertyCode: string | null;
    propertyTitle: string | null;
    propertyDeleted: boolean;
    scheduledAt: string;
    status: string;
  }>;
  attentionTasks: Array<{
    id: string;
    customerId: string;
    customerName: string | null;
    customerDeleted: boolean;
    title: string;
    dueAt: string | null;
    priority: string;
    isOverdue: boolean;
  }>;
  recentInteractions: Array<{
    id: string;
    customerId: string;
    customerName: string | null;
    customerDeleted: boolean;
    type: string;
    content: string;
    createdAt: string;
  }>;
  financeSummary: DashboardFinanceSummary | null;
  sectionErrors: Partial<
    Record<
      | "kpis"
      | "propertyByAvailability"
      | "upcomingAppointments"
      | "attentionTasks"
      | "recentInteractions"
      | "financeSummary",
      string
    >
  >;
}

/**
 * Computes [startUtcIso, endUtcIso) for "today" in Asia/Ho_Chi_Minh (UTC+7).
 */
export function getLocalDayBoundsUtc(
  now: Date = new Date(),
  tzOffsetMinutes: number = 420,
): { startUtcIso: string; endUtcIso: string } {
  const offsetMs = tzOffsetMinutes * 60_000;
  const localMs = now.getTime() + offsetMs;
  const localDate = new Date(localMs);
  const startLocalMs = Date.UTC(
    localDate.getUTCFullYear(),
    localDate.getUTCMonth(),
    localDate.getUTCDate(),
    0,
    0,
    0,
    0,
  );
  const startUtcMs = startLocalMs - offsetMs;
  const endUtcMs = startUtcMs + 24 * 60 * 60_000;
  return {
    startUtcIso: new Date(startUtcMs).toISOString(),
    endUtcIso: new Date(endUtcMs).toISOString(),
  };
}

export class DashboardService {
  constructor(
    private readonly client: Client,
    private readonly financeService?: FinanceService,
  ) {}

  async getSummary(
    now: Date = new Date(),
    tzOffsetMinutes: number = 420,
  ): Promise<DashboardSummary> {
    const nowIso = now.toISOString();
    const { startUtcIso, endUtcIso } = getLocalDayBoundsUtc(
      now,
      tzOffsetMinutes,
    );
    const sectionErrors: DashboardSummary["sectionErrors"] = {};

    const kpis = {
      activeProperties: 0,
      activeCustomers: 0,
      todayAppointments: 0,
      overdueTasks: 0,
    };

    try {
      const [pRes, cRes, aRes, tRes] = await Promise.all([
        this.client.execute(
          "SELECT COUNT(*) AS cnt FROM properties WHERE deleted_at IS NULL",
        ),
        this.client.execute(
          "SELECT COUNT(*) AS cnt FROM customers WHERE deleted_at IS NULL",
        ),
        this.client.execute({
          sql: `SELECT COUNT(*) AS cnt FROM viewing_appointments
                WHERE status = 'SCHEDULED' AND scheduled_at >= ? AND scheduled_at < ?`,
          args: [startUtcIso, endUtcIso],
        }),
        this.client.execute({
          sql: `SELECT COUNT(*) AS cnt FROM crm_tasks
                WHERE status = 'OPEN' AND due_at IS NOT NULL AND due_at < ?`,
          args: [nowIso],
        }),
      ]);
      kpis.activeProperties = Number(pRes.rows[0]?.cnt ?? 0);
      kpis.activeCustomers = Number(cRes.rows[0]?.cnt ?? 0);
      kpis.todayAppointments = Number(aRes.rows[0]?.cnt ?? 0);
      kpis.overdueTasks = Number(tRes.rows[0]?.cnt ?? 0);
    } catch {
      sectionErrors.kpis = "Không thể tải số liệu KPI.";
    }

    let propertyByAvailability: DashboardSummary["propertyByAvailability"] = [];
    try {
      const res = await this.client.execute(
        `SELECT availability_status AS status, COUNT(*) AS cnt
         FROM properties
         WHERE deleted_at IS NULL
         GROUP BY availability_status
         ORDER BY cnt DESC, availability_status ASC`,
      );
      propertyByAvailability = res.rows.map((r) => ({
        status: String((r as unknown as Record<string, unknown>).status),
        count: Number((r as unknown as Record<string, unknown>).cnt),
      }));
    } catch {
      sectionErrors.propertyByAvailability =
        "Không thể tải phân bổ nguồn hàng.";
    }

    let upcomingAppointments: DashboardSummary["upcomingAppointments"] = [];
    try {
      const res = await this.client.execute({
        sql: `SELECT a.id, a.customer_id, c.full_name AS customer_name, c.deleted_at AS customer_deleted_at,
                     a.property_id, p.code AS property_code, p.title AS property_title, p.deleted_at AS property_deleted_at,
                     a.scheduled_at, a.status
              FROM viewing_appointments a
              LEFT JOIN customers c ON c.id = a.customer_id
              LEFT JOIN properties p ON p.id = a.property_id
              WHERE a.status = 'SCHEDULED' AND a.scheduled_at >= ?
              ORDER BY a.scheduled_at ASC, a.id ASC
              LIMIT 5`,
        args: [startUtcIso],
      });
      upcomingAppointments = res.rows.map((r) => {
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
          status: String(row.status),
        };
      });
    } catch {
      sectionErrors.upcomingAppointments = "Không thể tải lịch hẹn sắp tới.";
    }

    let attentionTasks: DashboardSummary["attentionTasks"] = [];
    try {
      const res = await this.client.execute({
        sql: `SELECT t.id, t.customer_id, c.full_name AS customer_name, c.deleted_at AS customer_deleted_at,
                     t.title, t.due_at, t.priority
              FROM crm_tasks t
              LEFT JOIN customers c ON c.id = t.customer_id
              WHERE t.status = 'OPEN'
              ORDER BY
                CASE WHEN t.due_at IS NOT NULL AND t.due_at < ? THEN 0
                     WHEN t.due_at IS NOT NULL THEN 1
                     ELSE 2 END ASC,
                t.due_at ASC,
                t.id ASC
              LIMIT 5`,
        args: [nowIso],
      });
      attentionTasks = res.rows.map((r) => {
        const row = r as unknown as Record<string, unknown>;
        const dueAt = row.due_at != null ? String(row.due_at) : null;
        return {
          id: String(row.id),
          customerId: String(row.customer_id),
          customerName:
            row.customer_name != null ? String(row.customer_name) : null,
          customerDeleted: row.customer_deleted_at != null,
          title: String(row.title),
          dueAt,
          priority: String(row.priority),
          isOverdue: dueAt !== null && dueAt < nowIso,
        };
      });
    } catch {
      sectionErrors.attentionTasks = "Không thể tải công việc cần xử lý.";
    }

    let recentInteractions: DashboardSummary["recentInteractions"] = [];
    try {
      const res = await this.client.execute(
        `SELECT i.id, i.customer_id, c.full_name AS customer_name, c.deleted_at AS customer_deleted_at,
                i.type, i.content, i.created_at
         FROM customer_interactions i
         LEFT JOIN customers c ON c.id = i.customer_id
         ORDER BY i.created_at DESC, i.id ASC
         LIMIT 5`,
      );
      recentInteractions = res.rows.map((r) => {
        const row = r as unknown as Record<string, unknown>;
        return {
          id: String(row.id),
          customerId: String(row.customer_id),
          customerName:
            row.customer_name != null ? String(row.customer_name) : null,
          customerDeleted: row.customer_deleted_at != null,
          type: String(row.type),
          content: String(row.content),
          createdAt: String(row.created_at),
        };
      });
    } catch {
      sectionErrors.recentInteractions = "Không thể tải tương tác gần đây.";
    }

    let financeSummary: DashboardFinanceSummary | null = null;
    if (this.financeService) {
      try {
        financeSummary = await this.financeService.getCashflowSummary({});
      } catch {
        sectionErrors.financeSummary = "Không thể tải tổng hợp dòng tiền & hoa hồng.";
      }
    }

    return {
      kpis,
      propertyByAvailability,
      upcomingAppointments,
      attentionTasks,
      recentInteractions,
      financeSummary,
      sectionErrors,
    };
  }
}
