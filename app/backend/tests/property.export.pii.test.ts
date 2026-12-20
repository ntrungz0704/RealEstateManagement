import ExcelJS from "exceljs";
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
      DATA_DIR: "./data-test-export-pii",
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

async function readWorkbookText(rawBuffer: Buffer): Promise<string> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(rawBuffer as unknown as ArrayBuffer);
  const ws = wb.worksheets[0]!;
  const lines: string[] = [];
  ws.eachRow((row) => {
    lines.push(JSON.stringify(row.values));
  });
  return lines.join("\n");
}

describe("OD-REM-07 Excel Export PII Protection", () => {
  let activeApp: BuiltApp | null = null;

  afterEach(async () => {
    if (activeApp) {
      await activeApp.app.close();
      activeApp = null;
    }
  });

  it("excludes owner PII by default, requires both includePii=true and piiConfirmed=true to export PII", async () => {
    const { built, cookie } = await createAuthedApp();
    activeApp = built;

    await built.app.inject({
      method: "POST",
      url: "/api/v1/properties",
      headers: { cookie },
      payload: {
        title: "Synthetic Export Property",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        priceVnd: 5_000_000_000,
        areaSqm: 50,
        customFields: [
          {
            fieldKey: "owner_manager_info",
            fieldValue: "Synthetic Owner - 0900000999",
          },
        ],
      },
    });

    // 1. Default export MUST exclude PII
    const defaultRes = await built.app.inject({
      method: "GET",
      url: "/api/v1/properties/export-excel",
      headers: { cookie },
    });
    expect(defaultRes.statusCode).toBe(200);
    const defaultText = await readWorkbookText(defaultRes.rawPayload);
    expect(defaultText).toContain("Synthetic Export Property");
    expect(defaultText).not.toContain("0900000999");
    expect(defaultText).not.toContain("Synthetic Owner");

    // 2. includePii=true WITHOUT piiConfirmed=true MUST still exclude PII
    const unconfirmedRes = await built.app.inject({
      method: "GET",
      url: "/api/v1/properties/export-excel?includePii=true",
      headers: { cookie },
    });
    expect(unconfirmedRes.statusCode).toBe(200);
    const unconfirmedText = await readWorkbookText(unconfirmedRes.rawPayload);
    expect(unconfirmedText).not.toContain("0900000999");

    // 3. Explicit opt-in + confirmation includes PII
    const confirmedRes = await built.app.inject({
      method: "GET",
      url: "/api/v1/properties/export-excel?includePii=true&piiConfirmed=true",
      headers: { cookie },
    });
    expect(confirmedRes.statusCode).toBe(200);
    const confirmedText = await readWorkbookText(confirmedRes.rawPayload);
    expect(confirmedText).toContain("Synthetic Owner - 0900000999");
  });

  it("paginates beyond 100 rows to export all matching properties (105 synthetic rows)", async () => {
    const { built, cookie } = await createAuthedApp();
    activeApp = built;

    const now = "2026-12-21T00:00:00.000Z";
    for (let i = 1; i <= 105; i++) {
      await built.dbConn.client.execute({
        sql: `INSERT INTO properties (id, code, title, transaction_type, property_type_code, availability_status, verification_status, price_vnd, area_sqm, created_at, updated_at)
              VALUES (?, ?, ?, 'SALE', 'TOWNHOUSE', 'AVAILABLE', 'UNVERIFIED', 5000000000, 60, ?, ?)`,
        args: [
          `p-exp-${i}`,
          `BDS-${String(i).padStart(4, "0")}`,
          `Synthetic Row ${i}`,
          now,
          now,
        ],
      });
    }

    const res = await built.app.inject({
      method: "GET",
      url: "/api/v1/properties/export-excel",
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(res.rawPayload as unknown as ArrayBuffer);
    const ws = wb.worksheets[0]!;
    // 1 header row + 105 data rows = 106 rows
    expect(ws.rowCount).toBe(106);
  });
});
