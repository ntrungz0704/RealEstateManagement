import crypto from "node:crypto";
import { and, desc, eq, isNull, sql, type SQL } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "../../core/db/schema.js";
import {
  customers,
  deals,
  properties,
  propertyViewings,
  viewingAppointments,
  type PropertyViewingRow,
} from "../../core/db/schema.js";
import { withDbTransaction } from "../../core/db/transaction.js";
import type {
  CreateViewingInput,
  ListViewingsQuery,
  UpdateViewingInput,
} from "./viewing.schemas.js";

export class ViewingError extends Error {
  constructor(
    public readonly code: string,
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = "ViewingError";
  }
}

export class ViewingService {
  constructor(private readonly db: LibSQLDatabase<typeof schema>) {}

  private async validateAppointmentLinkage(
    appointmentId: string,
    propertyId: string,
    customerId: string,
  ): Promise<void> {
    const [appt] = await this.db
      .select()
      .from(viewingAppointments)
      .where(eq(viewingAppointments.id, appointmentId))
      .limit(1);

    if (!appt) {
      throw new ViewingError(
        "APPOINTMENT_NOT_FOUND",
        404,
        "Lịch hẹn xem nhà không tồn tại.",
      );
    }
    if (appt.propertyId !== propertyId) {
      throw new ViewingError(
        "APPOINTMENT_PROPERTY_MISMATCH",
        400,
        "Lịch hẹn không khớp với bất động sản của lượt xem.",
      );
    }
    if (appt.customerId !== customerId) {
      throw new ViewingError(
        "APPOINTMENT_CUSTOMER_MISMATCH",
        400,
        "Lịch hẹn không khớp với khách hàng của lượt xem.",
      );
    }
    if (appt.status === "CANCELLED" || appt.status === "NO_SHOW") {
      throw new ViewingError(
        "APPOINTMENT_INVALID_STATUS",
        400,
        `Không thể tạo lượt xem thực tế cho lịch hẹn đang ở trạng thái ${appt.status}.`,
      );
    }
  }

  private async validateDealLinkage(
    dealId: string,
    propertyId: string,
    customerId: string,
  ): Promise<void> {
    const [deal] = await this.db
      .select()
      .from(deals)
      .where(and(eq(deals.id, dealId), isNull(deals.deletedAt)))
      .limit(1);

    if (!deal) {
      throw new ViewingError(
        "DEAL_NOT_FOUND",
        404,
        "Giao dịch không tồn tại hoặc đã bị xóa.",
      );
    }
    if (deal.propertyId !== propertyId) {
      throw new ViewingError(
        "DEAL_PROPERTY_MISMATCH",
        400,
        "Giao dịch không khớp với bất động sản của lượt xem.",
      );
    }
    if (deal.primaryCustomerId !== customerId) {
      throw new ViewingError(
        "DEAL_CUSTOMER_MISMATCH",
        400,
        "Giao dịch không khớp với khách hàng chính của lượt xem.",
      );
    }
    // Note: Closed Deals (COMPLETED, LOST, CANCELLED) are explicitly ALLOWED per PO decision.
  }

  async createViewing(input: CreateViewingInput): Promise<PropertyViewingRow> {
    const [prop] = await this.db
      .select({ id: properties.id })
      .from(properties)
      .where(
        and(eq(properties.id, input.propertyId), isNull(properties.deletedAt)),
      )
      .limit(1);

    if (!prop) {
      throw new ViewingError(
        "PROPERTY_NOT_FOUND",
        404,
        "Bất động sản không tồn tại hoặc đã bị xóa.",
      );
    }

    const [cust] = await this.db
      .select({ id: customers.id })
      .from(customers)
      .where(
        and(eq(customers.id, input.customerId), isNull(customers.deletedAt)),
      )
      .limit(1);

    if (!cust) {
      throw new ViewingError(
        "CUSTOMER_NOT_FOUND",
        404,
        "Khách hàng không tồn tại hoặc đã bị xóa.",
      );
    }

    if (input.appointmentId) {
      await this.validateAppointmentLinkage(
        input.appointmentId,
        input.propertyId,
        input.customerId,
      );
    }

    if (input.dealId) {
      await this.validateDealLinkage(
        input.dealId,
        input.propertyId,
        input.customerId,
      );
    }

    const now = new Date().toISOString();
    const id = crypto.randomUUID();

    return withDbTransaction(this.db, async () => {
      await this.db.insert(propertyViewings).values({
        id,
        propertyId: input.propertyId,
        customerId: input.customerId,
        appointmentId: input.appointmentId ?? null,
        dealId: input.dealId ?? null,
        viewedAt: input.viewedAt,
        guideName: input.guideName ?? null,
        outcome: input.outcome,
        interestLevel: input.interestLevel ?? null,
        offeredPriceVnd: input.offeredPriceVnd ?? null,
        customerFeedback: input.customerFeedback ?? null,
        rejectionReason: input.rejectionReason ?? null,
        nextActionNote: input.nextActionNote ?? null,
        notes: input.notes ?? null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      });

      const [saved] = await this.db
        .select()
        .from(propertyViewings)
        .where(eq(propertyViewings.id, id))
        .limit(1);
      return saved!;
    });
  }

  async listViewings(query: ListViewingsQuery) {
    const conditions: SQL[] = [isNull(propertyViewings.deletedAt)];
    if (query.propertyId)
      conditions.push(eq(propertyViewings.propertyId, query.propertyId));
    if (query.customerId)
      conditions.push(eq(propertyViewings.customerId, query.customerId));
    if (query.dealId)
      conditions.push(eq(propertyViewings.dealId, query.dealId));
    if (query.outcome)
      conditions.push(eq(propertyViewings.outcome, query.outcome));

    const whereClause = and(...conditions);
    const offset = (query.page - 1) * query.pageSize;

    const [rawItems, countRows] = await Promise.all([
      this.db
        .select({
          viewing: propertyViewings,
          propertyCode: properties.code,
          propertyTitle: properties.title,
          customerName: customers.fullName,
          customerPhone: customers.phone,
        })
        .from(propertyViewings)
        .leftJoin(properties, eq(propertyViewings.propertyId, properties.id))
        .leftJoin(customers, eq(propertyViewings.customerId, customers.id))
        .where(whereClause)
        .orderBy(desc(propertyViewings.viewedAt), desc(propertyViewings.id))
        .limit(query.pageSize)
        .offset(offset),
      this.db
        .select({ total: sql<number>`COUNT(*)` })
        .from(propertyViewings)
        .where(whereClause),
    ]);

    const items = rawItems.map((r) => ({
      ...r.viewing,
      propertyCode: r.propertyCode ?? null,
      propertyTitle: r.propertyTitle ?? null,
      customerName: r.customerName ?? null,
      customerPhone: r.customerPhone ?? null,
    }));

    return {
      items,
      total: Number(countRows[0]?.total ?? 0),
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async getViewingById(id: string): Promise<PropertyViewingRow> {
    const [row] = await this.db
      .select()
      .from(propertyViewings)
      .where(
        and(eq(propertyViewings.id, id), isNull(propertyViewings.deletedAt)),
      )
      .limit(1);

    if (!row) {
      throw new ViewingError(
        "VIEWING_NOT_FOUND",
        404,
        "Lượt xem bất động sản không tồn tại.",
      );
    }
    return row;
  }

  async updateViewing(
    id: string,
    input: UpdateViewingInput,
  ): Promise<PropertyViewingRow> {
    const existing = await this.getViewingById(id);

    if (input.outcome !== undefined && input.outcome !== existing.outcome) {
      const order: readonly string[] = ["CONSIDERING", "INTERESTED", "OFFERED", "NOT_SUITABLE"];
      const curIdx = order.indexOf(existing.outcome);
      const nextIdx = order.indexOf(input.outcome);
      const isTerminal = existing.outcome === "OFFERED" || existing.outcome === "NOT_SUITABLE";
      const isAllowed = !isTerminal && (input.outcome === "NOT_SUITABLE" || nextIdx === curIdx + 1);
      if (!isAllowed) {
        throw new ViewingError(
          "INVALID_OUTCOME_TRANSITION",
          400,
          "Chỉ được chuyển trạng thái xem nhà từng bước một (không lùi, không nhảy vượt cấp).",
        );
      }
    }

    if (input.appointmentId) {
      await this.validateAppointmentLinkage(
        input.appointmentId,
        existing.propertyId,
        existing.customerId,
      );
    }

    if (input.dealId) {
      await this.validateDealLinkage(
        input.dealId,
        existing.propertyId,
        existing.customerId,
      );
    }

    const now = new Date().toISOString();
    const patch: Partial<typeof propertyViewings.$inferInsert> = {
      updatedAt: now,
    };
    if (input.appointmentId !== undefined)
      patch.appointmentId = input.appointmentId;
    if (input.dealId !== undefined) patch.dealId = input.dealId;
    if (input.viewedAt !== undefined) patch.viewedAt = input.viewedAt;
    if (input.guideName !== undefined) patch.guideName = input.guideName;
    if (input.outcome !== undefined) patch.outcome = input.outcome;
    if (input.interestLevel !== undefined)
      patch.interestLevel = input.interestLevel;
    if (input.offeredPriceVnd !== undefined)
      patch.offeredPriceVnd = input.offeredPriceVnd;
    if (input.customerFeedback !== undefined)
      patch.customerFeedback = input.customerFeedback;
    if (input.rejectionReason !== undefined)
      patch.rejectionReason = input.rejectionReason;
    if (input.nextActionNote !== undefined)
      patch.nextActionNote = input.nextActionNote;
    if (input.notes !== undefined) patch.notes = input.notes;

    await this.db
      .update(propertyViewings)
      .set(patch)
      .where(eq(propertyViewings.id, id));

    return this.getViewingById(id);
  }

  async softDeleteViewing(id: string): Promise<void> {
    await this.getViewingById(id);
    const now = new Date().toISOString();
    await this.db
      .update(propertyViewings)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(propertyViewings.id, id));
  }
}
