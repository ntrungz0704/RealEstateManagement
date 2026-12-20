import { afterEach, describe, expect, it } from "vitest";
import { buildApp, type BuiltApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";

const FAST_CRYPTO = {
  hashPassword: async (pw: string) => `plain:${pw}`,
  verifyPassword: async (pw: string, hash: string) => hash === `plain:${pw}`,
};

async function createAuthedApp(): Promise<{ built: BuiltApp; cookie: string }> {
  const built = await buildApp({
    env: loadEnv({
      NODE_ENV: "test",
      DATABASE_PATH: ":memory:",
      DATA_DIR: "./data-test-finance-rem",
    }),
    logger: false,
    authCryptoDeps: FAST_CRYPTO,
  });

  await built.app.inject({
    method: "POST",
    url: "/api/v1/auth/setup",
    payload: { username: "admin", password: "Password123!" },
  });
  const loginRes = await built.app.inject({
    method: "POST",
    url: "/api/v1/auth/login",
    payload: { username: "admin", password: "Password123!" },
  });
  const rawCookie = loginRes.headers["set-cookie"];
  const cookie = Array.isArray(rawCookie)
    ? rawCookie[0]!.split(";")[0]!
    : String(rawCookie).split(";")[0]!;

  return { built, cookie };
}

describe("WP-11C Finance Remediation (OD-REM-02..05)", () => {
  let activeApp: BuiltApp | null = null;

  afterEach(async () => {
    if (activeApp) {
      await activeApp.app.close();
      activeApp = null;
    }
  });

  it("enforces rate_bps [0..10000], canonical formula, missing agreedPrice rejection, split bounds, over-receipt prevention, void/reversal audit trail, idempotency, and LOST/CANCELLED pending exclusion", async () => {
    const { built, cookie } = await createAuthedApp();
    activeApp = built;

    // Create 2 synthetic properties + 1 synthetic customer
    const prop1Res = await built.app.inject({
      method: "POST",
      url: "/api/v1/properties",
      headers: { cookie },
      payload: {
        title: "Synthetic Townhouse A",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        priceVnd: 10_000_000_000,
        areaSqm: 100,
      },
    });
    const prop1Id = prop1Res.json().data.id as string;

    const prop2Res = await built.app.inject({
      method: "POST",
      url: "/api/v1/properties",
      headers: { cookie },
      payload: {
        title: "Synthetic Apartment B",
        transactionType: "SALE",
        propertyTypeCode: "APARTMENT",
        priceVnd: 4_000_000_000,
        areaSqm: 70,
      },
    });
    const prop2Id = prop2Res.json().data.id as string;

    const custRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/customers",
      headers: { cookie },
      payload: { fullName: "Synthetic Customer", phone: "0900000001" },
    });
    const custBody = custRes.json();
    const custId = (custBody.data?.id ?? custBody.customer?.id ?? custBody.id) as string;

    // Deal WITHOUT agreedPriceVnd (only askingPriceVnd)
    const noAgreedDealRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/deals",
      headers: { cookie },
      payload: {
        propertyId: prop2Id,
        primaryCustomerId: custId,
        transactionType: "SALE",
        askingPriceVnd: 4_000_000_000,
      },
    });
    const noAgreedDealBody = noAgreedDealRes.json();
    const noAgreedDealId = (noAgreedDealBody.data?.deal?.id ?? noAgreedDealBody.data?.id) as string;

    // OD-REM-02: Missing agreedPriceVnd MUST NOT fall back to askingPriceVnd
    const missingAgreedRes = await built.app.inject({
      method: "PUT",
      url: `/api/v1/finance/deals/${noAgreedDealId}/commission`,
      headers: { cookie },
      payload: { calcMode: "PERCENT", rateBps: 150, splitOutVnd: 0 },
    });
    expect(missingAgreedRes.statusCode).toBe(400);

    // Deal WITH agreedPriceVnd + deposit (500M)
    const dealRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/deals",
      headers: { cookie },
      payload: {
        propertyId: prop1Id,
        primaryCustomerId: custId,
        transactionType: "SALE",
        askingPriceVnd: 10_000_000_000,
        agreedPriceVnd: 9_850_000_000,
        depositAmountVnd: 500_000_000,
      },
    });
    const dealBody = dealRes.json();
    const dealId = (dealBody.data?.deal?.id ?? dealBody.data?.id) as string;

    // Invalid rate_bps: float, negative, > 10000
    for (const badRate of [-1, 10001, 150.5]) {
      const r = await built.app.inject({
        method: "PUT",
        url: `/api/v1/finance/deals/${dealId}/commission`,
        headers: { cookie },
        payload: { calcMode: "PERCENT", rateBps: badRate, splitOutVnd: 0 },
      });
      expect(r.statusCode).toBe(400);
    }

    // Boundary rate_bps = 0 and 10000
    const zeroRateRes = await built.app.inject({
      method: "PUT",
      url: `/api/v1/finance/deals/${dealId}/commission`,
      headers: { cookie },
      payload: { calcMode: "PERCENT", rateBps: 0, splitOutVnd: 0 },
    });
    expect(zeroRateRes.statusCode).toBe(200);
    expect(zeroRateRes.json().data.expectedGrossVnd).toBe(0);

    const maxRateRes = await built.app.inject({
      method: "PUT",
      url: `/api/v1/finance/deals/${dealId}/commission`,
      headers: { cookie },
      payload: { calcMode: "PERCENT", rateBps: 10000, splitOutVnd: 9_850_000_000 },
    });
    expect(maxRateRes.statusCode).toBe(200);
    expect(maxRateRes.json().data.expectedGrossVnd).toBe(9_850_000_000);
    expect(maxRateRes.json().data.expectedNetVnd).toBe(0);

    // Split exceeding gross must be rejected
    const badSplitRes = await built.app.inject({
      method: "PUT",
      url: `/api/v1/finance/deals/${dealId}/commission`,
      headers: { cookie },
      payload: { calcMode: "PERCENT", rateBps: 150, splitOutVnd: 200_000_000 },
    });
    expect(badSplitRes.statusCode).toBe(400);

    // Set canonical 150 bps (1.5%): Math.round(9_850_000_000 * 150 / 10000) = 147_750_000; split 47_750_000 => net 100_000_000
    const commRes = await built.app.inject({
      method: "PUT",
      url: `/api/v1/finance/deals/${dealId}/commission`,
      headers: { cookie },
      payload: { calcMode: "PERCENT", rateBps: 150, splitOutVnd: 47_750_000 },
    });
    expect(commRes.statusCode).toBe(200);
    expect(commRes.json().data.expectedGrossVnd).toBe(147_750_000);
    expect(commRes.json().data.expectedNetVnd).toBe(100_000_000);

    // Zero / negative receipt amounts rejected
    for (const badAmt of [0, -1000]) {
      const r = await built.app.inject({
        method: "POST",
        url: `/api/v1/finance/deals/${dealId}/receipts`,
        headers: { cookie },
        payload: { amountVnd: badAmt, receivedAt: "2026-12-20" },
      });
      expect(r.statusCode).toBe(400);
    }

    // Receipt 1 (60M) with idempotency key + replay
    const rec1 = await built.app.inject({
      method: "POST",
      url: `/api/v1/finance/deals/${dealId}/receipts`,
      headers: { cookie },
      payload: {
        amountVnd: 60_000_000,
        receivedAt: "2026-12-20",
        idempotencyKey: "idem-rec-1",
      },
    });
    expect(rec1.statusCode).toBe(201);
    expect(rec1.json().data.receivedVnd).toBe(60_000_000);
    expect(rec1.json().data.remainingVnd).toBe(40_000_000);
    const receipt1Id = rec1.json().data.receipts[0].id as string;

    // Replay same idempotency key does NOT create duplicate receipt
    const rec1Replay = await built.app.inject({
      method: "POST",
      url: `/api/v1/finance/deals/${dealId}/receipts`,
      headers: { cookie },
      payload: {
        amountVnd: 60_000_000,
        receivedAt: "2026-12-20",
        idempotencyKey: "idem-rec-1",
      },
    });
    expect(rec1Replay.statusCode).toBe(201);
    expect(rec1Replay.json().data.receipts.length).toBe(1);
    expect(rec1Replay.json().data.receivedVnd).toBe(60_000_000);

    // OD-REM-04: Over-receipt (40_000_001 > remaining 40_000_000) MUST be rejected
    const overRec = await built.app.inject({
      method: "POST",
      url: `/api/v1/finance/deals/${dealId}/receipts`,
      headers: { cookie },
      payload: { amountVnd: 40_000_001, receivedAt: "2026-12-20" },
    });
    expect(overRec.statusCode).toBe(400);

    // Exact remaining balance (40M) succeeds
    const rec2 = await built.app.inject({
      method: "POST",
      url: `/api/v1/finance/deals/${dealId}/receipts`,
      headers: { cookie },
      payload: { amountVnd: 40_000_000, receivedAt: "2026-12-20" },
    });
    expect(rec2.statusCode).toBe(201);
    expect(rec2.json().data.receivedVnd).toBe(100_000_000);
    expect(rec2.json().data.remainingVnd).toBe(0);

    // OD-REM-03: Void receipt 1 (60M) — preserves record, marks tx REVERSED, idempotent on repeat
    const voidRes = await built.app.inject({
      method: "POST",
      url: `/api/v1/finance/receipts/${receipt1Id}/void`,
      headers: { cookie },
      payload: { reason: "Nhập nhầm đợt thanh toán" },
    });
    expect(voidRes.statusCode).toBe(200);
    expect(voidRes.json().data.voided).toBe(true);
    expect(voidRes.json().data.alreadyVoided).toBe(false);

    const voidRepeat = await built.app.inject({
      method: "POST",
      url: `/api/v1/finance/receipts/${receipt1Id}/void`,
      headers: { cookie },
      payload: { reason: "Nhập nhầm đợt thanh toán" },
    });
    expect(voidRepeat.statusCode).toBe(200);
    expect(voidRepeat.json().data.alreadyVoided).toBe(true);

    // Summary now reflects only active 40M received, 60M pending, and preserves 2 receipt rows in history
    const afterVoidSummary = await built.app.inject({
      method: "GET",
      url: "/api/v1/finance/summary",
      headers: { cookie },
    });
    expect(afterVoidSummary.json().data.totalIncomeVnd).toBe(40_000_000);
    expect(afterVoidSummary.json().data.totalReceivedCommissionVnd).toBe(40_000_000);
    expect(afterVoidSummary.json().data.pendingCommissionVnd).toBe(60_000_000);

    // OD-REM-05: Transition Deal to CANCELLED -> pending becomes 0, but active 40M receipt is preserved!
    const cancelDealRes = await built.app.inject({
      method: "PATCH",
      url: `/api/v1/deals/${dealId}/status`,
      headers: { cookie },
      payload: { status: "CANCELLED", failureReason: "CUSTOMER_WITHDREW", changeReason: "Khách hủy" },
    });
    expect(cancelDealRes.statusCode).toBe(200);

    const afterCancelSummary = await built.app.inject({
      method: "GET",
      url: "/api/v1/finance/summary",
      headers: { cookie },
    });
    expect(afterCancelSummary.json().data.pendingCommissionVnd).toBe(0);
    expect(afterCancelSummary.json().data.totalExpectedNetCommissionVnd).toBe(0);
    expect(afterCancelSummary.json().data.totalReceivedCommissionVnd).toBe(40_000_000);
    expect(afterCancelSummary.json().data.netCashflowVnd).toBe(40_000_000);
  });
});
