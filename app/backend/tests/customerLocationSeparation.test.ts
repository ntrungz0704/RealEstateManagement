import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";
import { CustomerService } from "../src/modules/customer/customer.service.js";
import { generatePersonalizedMarketingContent } from "../src/modules/marketing/marketing.personalizer.js";
import type { CanonicalPropertySnapshot } from "../src/modules/marketing/marketing.service.js";

const SAMPLE_TAN_BINH_PROPERTY: CanonicalPropertySnapshot = {
  id: "prop-tb-1",
  code: "BDS-5563",
  title: "74 Nguyễn Thanh Tuyền, Tân Bình",
  transactionType: "SALE",
  propertyTypeCode: "TOWNHOUSE",
  propertyTypeLabel: "Nhà phố",
  priceVnd: 13_300_000_000,
  areaSqm: 69,
  unitPricePerSqm: 192_753_623,
  availabilityStatus: "FOR_SALE",
  verificationStatus: "UNVERIFIED",
  legalVerificationStatus: "UNVERIFIED",
  province: "TP Hồ Chí Minh",
  district: "Tân Bình",
  ward: "Phường 2",
  street: "Nguyễn Thanh Tuyền",
  fullAddress: "74 Nguyễn Thanh Tuyền, Phường 2, Tân Bình, TP Hồ Chí Minh",
  frontageM: "4.5",
  floors: "4",
  bedrooms: "4",
  bathrooms: "4",
  legalInfo: "Sổ hồng riêng",
  notes: "Nhà đẹp gần sân bay",
};

describe("Customer Name & Location Context Separation (Marketing Studio + CRM)", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it("keeps customer 'Trung' strictly separate from location 'Tân Bình' in Marketing Studio output", () => {
    const result = generatePersonalizedMarketingContent(
      SAMPLE_TAN_BINH_PROPERTY,
      "ZALO",
      {
        marketingPurpose: "EXISTING_CUSTOMER_RETENTION",
        targetAudience: "EXISTING_CUSTOMER",
        customerContext: {
          id: "cust-trung-1",
          fullName: "Trung",
          preferredLocation: "Tân Bình",
          budgetMaxVnd: 15_000_000_000,
          preferredAreaMinSqm: 60,
        },
      },
    );

    const combined = `${result.headline}\n${result.body}\n${result.caption}`;
    expect(combined).toContain("anh/chị Trung");
    expect(combined).toContain("khu vực Tân Bình");
    expect(combined).not.toMatch(/Tân Bình\s+Trung/i);
    expect(combined).not.toMatch(/Trung\s+Tân Bình/i);
  });

  it("preserves user-defined customer display names verbatim without auto-renaming", () => {
    const customNames = ["Trung", "Anh Trung (BĐS)", "Trung - Tân Bình VIP"];
    for (const displayName of customNames) {
      const result = generatePersonalizedMarketingContent(
        SAMPLE_TAN_BINH_PROPERTY,
        "ZALO",
        {
          marketingPurpose: "EXISTING_CUSTOMER_RETENTION",
          targetAudience: "EXISTING_CUSTOMER",
          customerContext: {
            id: randomUUID(),
            fullName: displayName,
            preferredLocation: "Tân Bình",
            budgetMaxVnd: null,
            preferredAreaMinSqm: null,
          },
        },
      );
      expect(result.body).toContain(`Chào anh/chị ${displayName},`);
      expect(result.body).not.toMatch(/Tân Bình\s+Trung/i);
    }
  });

  it("handles missing or blank customer identity without guessing a name", () => {
    const blankNameRes = generatePersonalizedMarketingContent(
      SAMPLE_TAN_BINH_PROPERTY,
      "ZALO",
      {
        marketingPurpose: "EXISTING_CUSTOMER_RETENTION",
        targetAudience: "EXISTING_CUSTOMER",
        customerContext: {
          id: "cust-blank",
          fullName: "   ",
          preferredLocation: "Tân Bình",
          budgetMaxVnd: null,
          preferredAreaMinSqm: null,
        },
      },
    );

    expect(blankNameRes.headline).not.toContain("Gửi anh/chị");
    expect(blankNameRes.body).toContain("Chào anh/chị, bên em mới cập nhật");
    expect(blankNameRes.body).not.toMatch(/Chào anh\/chị\s+,/);
  });

  it("allows multiple distinct CRM customers sharing the exact name 'Trung' without auto-merging or suffixing", async () => {
    const dbPath = path.join(
      os.tmpdir(),
      `cust-sep-test-${randomUUID()}.db`,
    );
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

    const svc = new CustomerService(built.dbConn.client);
    const first = await svc.create({
      fullName: "Trung",
      preferredLocation: "Tân Bình",
    });
    const second = await svc.create({
      fullName: "Trung",
      preferredLocation: "Quận 7",
    });

    expect(first.id).not.toBe(second.id);
    expect(first.fullName).toBe("Trung");
    expect(second.fullName).toBe("Trung");
    expect(first.preferredLocation).toBe("Tân Bình");
    expect(second.preferredLocation).toBe("Quận 7");
  });
});
