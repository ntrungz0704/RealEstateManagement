import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";
import {
  customers,
  dealCommissions,
  deals,
  properties,
} from "../src/core/db/schema.js";
import { CommissionAllocationService } from "../src/modules/finance/commissionAllocation.service.js";

describe("WP-FIN-02 — Multi-Participant Commission Allocation (50M / 30M / 20M)", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it("allocates 100M VND across 3 participants (50M / 30M / 20M), rejects mismatch, and enforces settlement bounds", async () => {
    const dbPath = path.join(os.tmpdir(), `wp-fin-02-${randomUUID()}.db`);
    const built = await buildApp({
      env: { ...loadEnv(), NODE_ENV: "test", DATABASE_PATH: dbPath },
      logger: false,
    });
    cleanups.push(async () => {
      await built.app.close();
      for (const suffix of ["", "-wal", "-shm"]) {
        try {
          if (fs.existsSync(`${dbPath}${suffix}`)) {
            fs.rmSync(`${dbPath}${suffix}`, { force: true });
          }
        } catch {
          // Windows handle release delay
        }
      }
    });

    const db = built.dbConn.db;
    const now = new Date().toISOString();
    const propId = randomUUID();
    const custId = randomUUID();
    const dealId = randomUUID();
    const commId = randomUUID();

    await db.insert(properties).values({
      id: propId,
      code: "BDS-7001",
      title: "Nhà phố chia hoa hồng 3 người",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
      availabilityStatus: "FOR_SALE",
      verificationStatus: "UNVERIFIED",
      notes: "",
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(customers).values({
      id: custId,
      fullName: "Khách Mua A",
      sourceTag: "MANUAL",
      pipelineStage: "NEGOTIATING",
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(deals).values({
      id: dealId,
      code: "DEAL-7001",
      propertyId: propId,
      primaryCustomerId: custId,
      transactionType: "SALE",
      status: "COMPLETED",
      agreedPriceVnd: 10_000_000_000,
      openedAt: now,
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(dealCommissions).values({
      id: commId,
      dealId,
      calcMode: "FIXED",
      fixedAmountVnd: 100_000_000,
      expectedGrossVnd: 100_000_000,
      splitOutVnd: 50_000_000,
      expectedNetVnd: 50_000_000,
      createdAt: now,
      updatedAt: now,
    });

    const svc = new CommissionAllocationService(built.dbConn);

    // 1. Rejects mismatched sum (90M != 100M)
    await expect(
      svc.setDealAllocations(dealId, [
        { participantName: "Người A", participantRole: "BROKER", allocatedVnd: 50_000_000 },
        { participantName: "Người B", participantRole: "CO_BROKER", allocatedVnd: 40_000_000 },
      ]),
    ).rejects.toMatchObject({ code: "ALLOCATION_RECONCILIATION_MISMATCH" });

    // 2. Accepts exact 50M / 30M / 20M = 100M split
    const alloc = await svc.setDealAllocations(dealId, [
      { participantName: "Người A", participantRole: "BROKER", shareBps: 5000, allocatedVnd: 50_000_000 },
      { participantName: "Người B", participantRole: "CO_BROKER", shareBps: 3000, allocatedVnd: 30_000_000 },
      { participantName: "Người C", participantRole: "REFERRAL", shareBps: 2000, allocatedVnd: 20_000_000 },
    ]);
    expect(alloc.reconciled).toBe(true);
    expect(alloc.totalAllocatedVnd).toBe(100_000_000);
    expect(alloc.totalOutstandingVnd).toBe(100_000_000);
    expect(alloc.items).toHaveLength(3);

    // 3. Partial settlement on Người B (10M / 30M)
    const personB = alloc.items.find((i) => i.participantName === "Người B")!;
    const partial = await svc.recordParticipantSettlement(personB.id, 10_000_000);
    expect(partial.settlementStatus).toBe("PARTIAL");
    expect(partial.settledVnd).toBe(10_000_000);
    expect(partial.outstandingVnd).toBe(20_000_000);

    // 4. Rejects over-settlement (25M > 20M remaining)
    await expect(
      svc.recordParticipantSettlement(personB.id, 25_000_000),
    ).rejects.toMatchObject({ code: "OVER_SETTLEMENT_REJECTED" });

    // 5. Final settlement completes Người B
    const finalB = await svc.recordParticipantSettlement(personB.id, 20_000_000);
    expect(finalB.settlementStatus).toBe("SETTLED");
    expect(finalB.outstandingVnd).toBe(0);
  });
});
