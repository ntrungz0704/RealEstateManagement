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
      DATA_DIR: "./data-test-finance",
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

describe("WP-11C Finance, Commission & Cashflow APIs", () => {
  let activeApp: BuiltApp | null = null;

  afterEach(async () => {
    if (activeApp) {
      await activeApp.app.close();
      activeApp = null;
    }
  });

  it("enforces commission rounding, split_out_vnd, anti double-counting, OD-11A-04 and OD-11A-05", async () => {
    const { built, cookie } = await createAuthedApp();
    activeApp = built;

    // 1. Create Property + Customer + Deal (with deposit = 500M VND)
    const prop1Res = await built.app.inject({
      method: "POST",
      url: "/api/v1/properties",
      headers: { cookie },
      payload: {
        title: "Nhà phố 100m2 Tân Bình",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        priceVnd: 10_000_000_000,
        areaSqm: 100,
      },
    });
    expect(prop1Res.statusCode).toBe(201);
    const prop1Id = prop1Res.json().data.id as string;

    const prop2Res = await built.app.inject({
      method: "POST",
      url: "/api/v1/properties",
      headers: { cookie },
      payload: {
        title: "Căn hộ 70m2 Phú Nhuận",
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
      payload: { fullName: "Nguyễn Văn A", phone: "0909123456" },
    });
    expect(custRes.statusCode).toBe(201);
    const custBody = custRes.json();
    const custId = (custBody.data?.id ?? custBody.customer?.id ?? custBody.id) as string;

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
    expect(dealRes.statusCode).toBe(201);
    const dealBody = dealRes.json();
    const dealId = (dealBody.data?.deal?.id ?? dealBody.data?.id) as string;

    // OD-11A-04: Deposit of 500M MUST NOT appear in cashflow summary
    const emptySummary = await built.app.inject({
      method: "GET",
      url: "/api/v1/finance/summary",
      headers: { cookie },
    });
    expect(emptySummary.statusCode).toBe(200);
    expect(emptySummary.json().data.totalIncomeVnd).toBe(0);
    expect(emptySummary.json().data.netCashflowVnd).toBe(0);

    // 2. Configure Commission: 1.5% of 9,850,000,000 = 147,750,000; splitOut = 47,750,000 => net = 100,000,000
    const commRes = await built.app.inject({
      method: "PUT",
      url: `/api/v1/finance/deals/${dealId}/commission`,
      headers: { cookie },
      payload: {
        calcMode: "PERCENT",
        ratePercent: 1.5,
        splitOutVnd: 47_750_000,
        notes: "Chia đầu chủ 47.75tr",
      },
    });
    expect(commRes.statusCode).toBe(200);
    expect(commRes.json().data.expectedGrossVnd).toBe(147_750_000);
    expect(commRes.json().data.expectedNetVnd).toBe(100_000_000);
    expect(commRes.json().data.remainingVnd).toBe(100_000_000);

    // 3. Record 1st receipt: 60,000,000 VND
    const recRes = await built.app.inject({
      method: "POST",
      url: `/api/v1/finance/deals/${dealId}/receipts`,
      headers: { cookie },
      payload: {
        amountVnd: 60_000_000,
        receivedAt: "2026-12-20",
        paymentMethod: "BANK_TRANSFER",
        payerName: "Chủ nhà",
      },
    });
    expect(recRes.statusCode).toBe(201);
    expect(recRes.json().data.receivedVnd).toBe(60_000_000);
    expect(recRes.json().data.remainingVnd).toBe(40_000_000);

    // Anti double-counting: manual INCOME with category COMMISSION must be rejected
    const dupRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/finance/transactions",
      headers: { cookie },
      payload: {
        type: "INCOME",
        category: "COMMISSION",
        amountVnd: 60_000_000,
        occurredAt: "2026-12-20",
        description: "Thu trùng",
      },
    });
    expect(dupRes.statusCode).toBe(400);

    // OD-11A-05: mismatched dealId + propertyId must be rejected
    const mismatchRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/finance/transactions",
      headers: { cookie },
      payload: {
        type: "EXPENSE",
        category: "MARKETING",
        amountVnd: 2_000_000,
        occurredAt: "2026-12-20",
        dealId,
        propertyId: prop2Id,
        description: "Chạy quảng cáo Facebook",
      },
    });
    expect(mismatchRes.statusCode).toBe(400);

    // Valid expense with nullable dealId/propertyId
    const expRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/finance/transactions",
      headers: { cookie },
      payload: {
        type: "EXPENSE",
        category: "MARKETING",
        amountVnd: 5_000_000,
        occurredAt: "2026-12-20",
        description: "Quảng cáo BĐS tháng 12",
      },
    });
    expect(expRes.statusCode).toBe(201);

    // Verify final cashflow summary: income 60M, expense 5M, net 55M, pending commission 40M
    const finalSummary = await built.app.inject({
      method: "GET",
      url: "/api/v1/finance/summary",
      headers: { cookie },
    });
    expect(finalSummary.statusCode).toBe(200);
    const s = finalSummary.json().data;
    expect(s.totalIncomeVnd).toBe(60_000_000);
    expect(s.commissionIncomeVnd).toBe(60_000_000);
    expect(s.totalExpenseVnd).toBe(5_000_000);
    expect(s.netCashflowVnd).toBe(55_000_000);
    expect(s.pendingCommissionVnd).toBe(40_000_000);
  });
});
