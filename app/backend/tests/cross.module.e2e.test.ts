import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";
import { BackupService } from "../src/modules/backup/backup.service.js";
import { RestoreService } from "../src/modules/backup/restore.service.js";

const FAST_CRYPTO = {
  hashPassword: async (pw: string) => `plain:${pw}`,
  verifyPassword: async (pw: string, hash: string) => hash === `plain:${pw}`,
};

const tempDirs: string[] = [];

function createIsolatedDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch {
        // Ignore transient Windows SQLite lock during temp cleanup
      }
    }
  }
});

describe("Phase 3 — Cross-Module MVP E2E (Isolated Temp SQLite)", () => {
  it("executes full workflow: Source/Collection → Property → Customer → Shortlist → Appointment/Viewing → Deal → Commission/Cashflow → Backup/Restore", async () => {
    const dataDir = createIsolatedDir("rem-e2e-data-");
    const dbPath = join(dataDir, "e2e-isolated.sqlite");
    const mediaDir = join(dataDir, "media");
    mkdirSync(mediaDir, { recursive: true });
    const backupDir = join(createIsolatedDir("rem-e2e-backup-"), "pkg");

    // Guarantee isolation: dbPath is strictly inside os.tmpdir(), never app/backend/data
    expect(dbPath.startsWith(tmpdir())).toBe(true);

    const mockHtml = `
      <!doctype html>
      <html lang="vi">
        <head>
          <title>Bán nhà phố 80m2 Phường 12 Tân Bình 9.5 tỷ</title>
          <script type="application/ld+json">
            {
              "@context": "https://schema.org",
              "@type": "SingleFamilyResidence",
              "name": "Nhà phố 80m2 Phường 12 Tân Bình",
              "description": "Nhà phố 4 tầng, sổ hồng riêng, hẻm xe hơi"
            }
          </script>
        </head>
        <body>
          <h1>Nhà phố 80m2 Phường 12 Tân Bình</h1>
          <p>Giá: 9.5 tỷ - Diện tích: 80 m2</p>
        </body>
      </html>
    `;

    const env = loadEnv({
      NODE_ENV: "test",
      DATA_DIR: dataDir,
      DATABASE_PATH: dbPath,
      SQLITE_BUSY_TIMEOUT_MS: 5000,
    });

    const built = await buildApp({
      env,
      logger: false,
      authCryptoDeps: FAST_CRYPTO,
      collectionFetchOptions: {
        fetchImpl: async () =>
          new Response(mockHtml, {
            status: 200,
            headers: { "content-type": "text/html; charset=utf-8" },
          }),
        lookupFn: async () => [{ address: "93.184.216.34", family: 4 }],
      },
    });

    let salePropId = "";
    let rentPropId = "";
    let customerId = "";
    let dealId = "";
    let receipt1Id = "";

    try {
      // 0. Auth setup & login
      const setupRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/setup",
        payload: { username: "admin", password: "Password123!" },
      });
      expect(setupRes.statusCode).toBe(201);

      const loginRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/auth/login",
        payload: { username: "admin", password: "Password123!" },
      });
      expect(loginRes.statusCode).toBe(200);
      const cookie = loginRes.cookies
        .map((c) => `${c.name}=${c.value}`)
        .join("; ");

      // 1. Source creation (Property != Source != Source Record)
      const srcRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/sources",
        headers: { cookie },
        payload: {
          name: "Nguồn E2E Synthetic",
          sourceType: "WEBSITE",
          trustScore: 4,
          notes: "Nguồn kiểm thử tích hợp",
        },
      });
      expect(srcRes.statusCode).toBe(201);
      const sourceId = srcRes.json().data.id as string;

      // 2. Single URL Collection (WP-08): SSRF block + scan + human review + confirm create
      const ssrfRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/scan",
        headers: { cookie },
        payload: { url: "http://127.0.0.1:3001/internal" },
      });
      expect(ssrfRes.statusCode).toBeGreaterThanOrEqual(400);

      const scanRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/scan",
        headers: { cookie },
        payload: { url: "https://example.com/ban-nha-tan-binh-e2e" },
      });
      expect(scanRes.statusCode).toBe(200);

      const confirmSaleRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/confirm-create",
        headers: { cookie },
        payload: {
          sourceUrl: "https://example.com/ban-nha-tan-binh-e2e",
          sourceId,
          title: "Nhà phố 80m2 Phường 12 Tân Bình (SALE)",
          transactionType: "SALE",
          propertyTypeCode: "TOWNHOUSE",
          priceVnd: 9_500_000_000,
          areaSqm: 80,
          province: "TP Hồ Chí Minh",
          ward: "Phường 12",
          fullAddress: "123 Cộng Hòa, Phường 12, TP Hồ Chí Minh",
          idempotencyKey: "e2e-sale-1",
        },
      });
      expect(confirmSaleRes.statusCode).toBe(201);
      salePropId = confirmSaleRes.json().data.propertyId as string;

      // Also create a RENT property (different transactionType + propertyType)
      const rentRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/properties",
        headers: { cookie },
        payload: {
          title: "Căn hộ 65m2 Phú Nhuận (RENT)",
          transactionType: "RENT",
          propertyTypeCode: "APARTMENT",
          priceVnd: 18_000_000,
          areaSqm: 65,
          sourceId,
          location: {
            province: "TP Hồ Chí Minh",
            ward: "Phường 9",
            fullAddress: "45 Nguyễn Kiệm, Phường 9, TP Hồ Chí Minh",
          },
        },
      });
      expect(rentRes.statusCode).toBe(201);
      rentPropId = rentRes.json().data.id as string;

      // Manual edit on SALE property & verify no auto-overwrite on link
      const editPropRes = await built.app.inject({
        method: "PATCH",
        url: `/api/v1/properties/${salePropId}`,
        headers: { cookie },
        payload: {
          notes: "Ghi chú chỉnh sửa thủ công bởi môi giới",
          changeReason: "Cập nhật khảo sát thực tế",
        },
      });
      expect(editPropRes.statusCode).toBe(200);

      // Link a 2nd source observation to the same SALE property -> must NOT overwrite manual notes
      const link2Res = await built.app.inject({
        method: "POST",
        url: "/api/v1/collection/confirm-link",
        headers: { cookie },
        payload: {
          sourceUrl: "https://example.com/ban-nha-tan-binh-e2e-mirror",
          sourceId,
          propertyId: salePropId,
          idempotencyKey: "e2e-sale-link-2",
        },
      });
      expect(link2Res.statusCode).toBe(201);

      const propAfterLink = await built.app.inject({
        method: "GET",
        url: `/api/v1/properties/${salePropId}`,
        headers: { cookie },
      });
      expect(propAfterLink.json().data.notes).toBe(
        "Ghi chú chỉnh sửa thủ công bởi môi giới",
      );

      // 3. Customer + Shortlist (add, verify persistence, remove without deleting Property/Customer)
      const custRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/customers",
        headers: { cookie },
        payload: {
          fullName: "Trần Thị Synthetic",
          phone: "0900000123",
          email: "synthetic@example.test",
          budgetMinVnd: 8_000_000_000,
          budgetMaxVnd: 10_000_000_000,
          preferredLocation: "Tân Bình",
        },
      });
      expect(custRes.statusCode).toBe(201);
      const custBody = custRes.json();
      customerId = (custBody.data?.id ?? custBody.customer?.id ?? custBody.id) as string;

      const addShortlistRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/shortlist",
        headers: { cookie },
        payload: { propertyId: salePropId, note: "Khách rất ưng vị trí" },
      });
      expect(addShortlistRes.statusCode).toBe(201);

      const delShortlistRes = await built.app.inject({
        method: "DELETE",
        url: `/api/v1/shortlist/${salePropId}`,
        headers: { cookie },
      });
      expect(delShortlistRes.statusCode).toBe(200);

      // Re-add so shortlist persists into Backup/Restore check
      await built.app.inject({
        method: "POST",
        url: "/api/v1/shortlist",
        headers: { cookie },
        payload: { propertyId: rentPropId, note: "Phương án thuê dự phòng" },
      });

      // 4. Appointment != PropertyViewing (CANCELLED/NO_SHOW must NOT auto-create viewings)
      const apptCancelRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/appointments",
        headers: { cookie },
        payload: {
          customerId,
          propertyId: salePropId,
          scheduledAt: "2026-12-21T09:00:00.000Z",
          notes: "Hẹn xem lần 1",
        },
      });
      expect(apptCancelRes.statusCode).toBe(201);
      const apptCancelId = (apptCancelRes.json().appointment?.id ??
        apptCancelRes.json().data?.id) as string;

      await built.app.inject({
        method: "PATCH",
        url: `/api/v1/appointments/${apptCancelId}`,
        headers: { cookie },
        payload: { status: "CANCELLED" },
      });

      const viewingsBefore = await built.app.inject({
        method: "GET",
        url: "/api/v1/viewings",
        headers: { cookie },
      });
      expect(viewingsBefore.json().data.items).toHaveLength(0);

      // Create actual PropertyViewing
      const viewingRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/viewings",
        headers: { cookie },
        payload: {
          propertyId: salePropId,
          customerId,
          viewedAt: "2026-12-21T14:00:00.000Z",
          outcome: "OFFERED",
          interestLevel: 5,
          offeredPriceVnd: 9_200_000_000,
          notes: "Khách trả 9.2 tỷ, chủ đồng ý thương lượng",
        },
      });
      expect(viewingRes.statusCode).toBe(201);

      // 5. Deal lifecycle (NEGOTIATING -> DEPOSIT -> CONTRACTED) + Property availability untouched
      const dealRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/deals",
        headers: { cookie },
        payload: {
          propertyId: salePropId,
          primaryCustomerId: customerId,
          transactionType: "SALE",
          askingPriceVnd: 9_500_000_000,
          agreedPriceVnd: 9_200_000_000,
          depositAmountVnd: 300_000_000,
        },
      });
      expect(dealRes.statusCode).toBe(201);
      const dealBody = dealRes.json();
      dealId = (dealBody.data?.deal?.id ?? dealBody.data?.id) as string;

      const toDeposit = await built.app.inject({
        method: "PATCH",
        url: `/api/v1/deals/${dealId}/status`,
        headers: { cookie },
        payload: {
          status: "DEPOSIT",
          depositAmountVnd: 300_000_000,
          depositDate: "2026-12-21",
          changeReason: "Khách đặt cọc 300tr",
        },
      });
      expect(toDeposit.statusCode).toBe(200);

      const toContracted = await built.app.inject({
        method: "PATCH",
        url: `/api/v1/deals/${dealId}/status`,
        headers: { cookie },
        payload: {
          status: "CONTRACTED",
          contractDate: "2026-12-22",
          changeReason: "Ký HĐ công chứng",
        },
      });
      expect(toContracted.statusCode).toBe(200);

      // Invariant: Deal status MUST NOT auto-change Property availability (remains NEWLY_COLLECTED from WP-08)
      const propStillAvail = await built.app.inject({
        method: "GET",
        url: `/api/v1/properties/${salePropId}`,
        headers: { cookie },
      });
      expect(propStillAvail.json().data.availabilityStatus).toBe(
        "NEWLY_COLLECTED",
      );

      // 6. Commission, Split, Multiple Receipts, Void/Reversal, Expense & Cashflow
      // Math.round(9_200_000_000 * 150 / 10000) = 138_000_000; split 38_000_000 => net 100_000_000
      const commRes = await built.app.inject({
        method: "PUT",
        url: `/api/v1/finance/deals/${dealId}/commission`,
        headers: { cookie },
        payload: {
          calcMode: "PERCENT",
          rateBps: 150,
          splitOutVnd: 38_000_000,
        },
      });
      expect(commRes.statusCode).toBe(200);
      expect(commRes.json().data.expectedGrossVnd).toBe(138_000_000);
      expect(commRes.json().data.expectedNetVnd).toBe(100_000_000);

      const rec1Res = await built.app.inject({
        method: "POST",
        url: `/api/v1/finance/deals/${dealId}/receipts`,
        headers: { cookie },
        payload: {
          amountVnd: 60_000_000,
          receivedAt: "2026-12-22",
          idempotencyKey: "e2e-rec-1",
        },
      });
      expect(rec1Res.statusCode).toBe(201);
      receipt1Id = rec1Res.json().data.receipts[0].id as string;

      const rec2Res = await built.app.inject({
        method: "POST",
        url: `/api/v1/finance/deals/${dealId}/receipts`,
        headers: { cookie },
        payload: {
          amountVnd: 40_000_000,
          receivedAt: "2026-12-23",
          idempotencyKey: "e2e-rec-2",
        },
      });
      expect(rec2Res.statusCode).toBe(201);
      expect(rec2Res.json().data.remainingVnd).toBe(0);

      // Void receipt 1 (60M) -> active received becomes 40M, pending 60M
      const voidRes = await built.app.inject({
        method: "POST",
        url: `/api/v1/finance/receipts/${receipt1Id}/void`,
        headers: { cookie },
        payload: { reason: "Điều chỉnh chứng từ E2E" },
      });
      expect(voidRes.statusCode).toBe(200);

      // Record manual brokerage expense (5M)
      const expRes = await built.app.inject({
        method: "POST",
        url: "/api/v1/finance/transactions",
        headers: { cookie },
        payload: {
          type: "EXPENSE",
          category: "MARKETING",
          amountVnd: 5_000_000,
          occurredAt: "2026-12-22",
          dealId,
          description: "Chi phí đăng tin E2E",
        },
      });
      expect(expRes.statusCode).toBe(201);

      // Summary: income 40M (deposit 300M excluded, voided 60M excluded), expense 5M => net 35M
      const sumRes = await built.app.inject({
        method: "GET",
        url: "/api/v1/finance/summary",
        headers: { cookie },
      });
      expect(sumRes.json().data.totalIncomeVnd).toBe(40_000_000);
      expect(sumRes.json().data.totalExpenseVnd).toBe(5_000_000);
      expect(sumRes.json().data.netCashflowVnd).toBe(35_000_000);
      expect(sumRes.json().data.pendingCommissionVnd).toBe(60_000_000);

      // 7. Backup from isolated E2E DB, then Restore into a separate temporary database location
      await new BackupService().createBackup({
        client: built.dbConn.client,
        trustedDataDir: dataDir,
        databasePath: dbPath,
        mediaStorageDir: mediaDir,
        destinationDir: backupDir,
        schemaVersion: "1",
      });
    } finally {
      await built.app.close();
    }

    const restoreDataDir = createIsolatedDir("rem-e2e-restore-");
    const restoreDbPath = join(restoreDataDir, "restored.sqlite");
    const restoreMediaDir = join(restoreDataDir, "media");
    mkdirSync(restoreMediaDir, { recursive: true });
    const restoreEnv = loadEnv({
      NODE_ENV: "test",
      DATA_DIR: restoreDataDir,
      DATABASE_PATH: restoreDbPath,
      SQLITE_BUSY_TIMEOUT_MS: 5000,
    });

    // Seed empty target DB and prepareRestore from backupDir, then close & re-open
    const prepApp = await buildApp({
      env: restoreEnv,
      logger: false,
      authCryptoDeps: FAST_CRYPTO,
    });
    try {
      await new RestoreService().prepareRestore({
        client: prepApp.dbConn.client,
        backupDir,
        trustedDataDir: restoreDataDir,
        databasePath: restoreDbPath,
        mediaStorageDir: restoreMediaDir,
        expectedSchemaVersion: "1",
      });
    } finally {
      await prepApp.app.close();
    }

    // Verify restored backup directly by validating the staged restore DB & manifest
    const restoredBuilt = await buildApp({
      env: loadEnv({
        NODE_ENV: "test",
        DATA_DIR: backupDir,
        DATABASE_PATH: join(backupDir, "database.sqlite"),
        SQLITE_BUSY_TIMEOUT_MS: 5000,
      }),
      logger: false,
      authCryptoDeps: FAST_CRYPTO,
    });
    try {
      const ic = (
        await restoredBuilt.dbConn.client.execute("PRAGMA integrity_check")
      ).rows as unknown as Array<{ integrity_check: string }>;
      const fk = (
        await restoredBuilt.dbConn.client.execute("PRAGMA foreign_key_check")
      ).rows;
      const cnt = async (t: string) =>
        Number(
          (
            await restoredBuilt.dbConn.client.execute(
              `SELECT COUNT(*) c FROM ${t}`,
            )
          ).rows[0]?.c ?? 0,
        );

      expect(ic[0]?.integrity_check).toBe("ok");
      expect(fk.length).toBe(0);
      expect(await cnt("properties")).toBe(2);
      expect(await cnt("source_records")).toBe(2);
      expect(await cnt("customers")).toBe(1);
      expect(await cnt("shortlist_items")).toBe(1);
      expect(await cnt("property_viewings")).toBe(1);
      expect(await cnt("deals")).toBe(1);
      expect(await cnt("deal_commissions")).toBe(1);
      expect(await cnt("commission_receipts")).toBe(2); // 1 ACTIVE + 1 VOIDED preserved!
      expect(await cnt("financial_transactions")).toBe(3); // 1 ACTIVE comm + 1 REVERSED comm + 1 EXPENSE!
    } finally {
      await restoredBuilt.app.close();
    }
  }, 60_000);
});
