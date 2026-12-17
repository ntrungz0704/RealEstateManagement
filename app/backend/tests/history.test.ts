import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp, type BuiltApp } from "../src/app.js";
import { loadEnv } from "../src/core/config/env.js";
import { properties, propertyHistory } from "../src/core/db/schema.js";
import { PropertyService } from "../src/modules/property/property.service.js";

function extractCookie(setCookie: string | string[] | undefined): string {
  const raw = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  return (raw ?? "").split(";")[0] ?? "";
}

const PNG_MAGIC = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
]);

function buildMultipartPayload(filename: string, content: Buffer) {
  const boundary = "----HistoryTestBoundary";
  const header = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: image/png\r\n\r\n`,
    "utf8",
  );
  const footer = Buffer.from(`\r\n--${boundary}--\r\n`, "utf8");
  return {
    boundary,
    payload: Buffer.concat([header, content, footer]),
  };
}

describe("PBI-006 Property Change History", () => {
  let built: BuiltApp | undefined;
  const tempDirs: string[] = [];

  afterEach(async () => {
    if (built) {
      await built.app.close();
      built = undefined;
    }
    for (const dir of tempDirs.splice(0)) {
      try {
        fs.rmSync(dir, {
          recursive: true,
          force: true,
          maxRetries: 3,
          retryDelay: 50,
        });
      } catch {
        // Ignore Windows cleanup EPERM
      }
    }
  });

  async function setupApp() {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "rem-hist-"));
    tempDirs.push(dataDir);
    const env = loadEnv({
      ...process.env,
      NODE_ENV: "test",
      DATABASE_PATH: ":memory:",
      DATA_DIR: dataDir,
    });
    built = await buildApp({ env, logger: false });
    const setupRes = await built.app.inject({
      method: "POST",
      url: "/api/v1/auth/setup",
      payload: { username: "admin", password: "ValidPassword123!" },
    });
    return {
      app: built.app,
      db: built.dbConn.db,
      cookie: extractCookie(setupRes.headers["set-cookie"]),
    };
  }

  it("enforces auth (401), 404 for missing property, invalid pagination (400), and append-only routes", async () => {
    const { app, cookie } = await setupApp();

    const unauth = await app.inject({
      method: "GET",
      url: "/api/v1/properties/11111111-1111-4111-8111-111111111111/history",
    });
    expect(unauth.statusCode).toBe(401);

    const notFound = await app.inject({
      method: "GET",
      url: "/api/v1/properties/11111111-1111-4111-8111-111111111111/history",
      headers: { cookie },
    });
    expect(notFound.statusCode).toBe(404);

    const badPage = await app.inject({
      method: "GET",
      url: "/api/v1/properties/11111111-1111-4111-8111-111111111111/history?page=0",
      headers: { cookie },
    });
    expect(badPage.statusCode).toBe(400);

    // No POST/DELETE endpoints for history
    const postAttempt = await app.inject({
      method: "POST",
      url: "/api/v1/properties/11111111-1111-4111-8111-111111111111/history",
      headers: { cookie },
      payload: {},
    });
    expect(postAttempt.statusCode).toBe(404);
  });

  it("records PropertyCreated, field/location/customField updates, skips no-ops, and records MediaAdded/MediaRemoved", async () => {
    const { app, db, cookie } = await setupApp();

    const createRes = await app.inject({
      method: "POST",
      url: "/api/v1/properties",
      headers: { cookie },
      payload: {
        title: "Nhà phố Quận 7",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        priceVnd: 7800000000,
        areaSqm: 100,
      },
    });
    expect(createRes.statusCode).toBe(201);
    const propId = createRes.json().data.id as string;

    // Update title, price, availabilityStatus, location, customFields with changeReason
    const patchRes = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${propId}`,
      headers: { cookie },
      payload: {
        title: "Nhà phố Quận 7 (Mặt tiền)",
        priceVnd: 8200000000,
        availabilityStatus: "FOR_SALE",
        location: { district: "Quận 7", province: "TP.HCM" },
        customFields: [{ fieldKey: "bedrooms", fieldValue: "4" }],
        changeReason: "Chủ nhà điều chỉnh giá và bổ sung thông tin",
      },
    });
    expect(patchRes.statusCode).toBe(200);

    const beforeNoop = await db
      .select()
      .from(propertyHistory)
      .where(eq(propertyHistory.propertyId, propId));

    // No-op update must not create any history entries
    const noopRes = await app.inject({
      method: "PATCH",
      url: `/api/v1/properties/${propId}`,
      headers: { cookie },
      payload: {
        title: "Nhà phố Quận 7 (Mặt tiền)",
        priceVnd: 8200000000,
      },
    });
    expect(noopRes.statusCode).toBe(200);

    const afterNoop = await db
      .select()
      .from(propertyHistory)
      .where(eq(propertyHistory.propertyId, propId));
    expect(afterNoop).toHaveLength(beforeNoop.length);

    // Media upload & delete
    const mp = buildMultipartPayload("front.png", PNG_MAGIC);
    const upRes = await app.inject({
      method: "POST",
      url: `/api/v1/properties/${propId}/media`,
      headers: {
        cookie,
        "content-type": `multipart/form-data; boundary=${mp.boundary}`,
      },
      payload: mp.payload,
    });
    expect(upRes.statusCode).toBe(201);
    const mediaId = upRes.json().data.id as string;

    const delMedia = await app.inject({
      method: "DELETE",
      url: `/api/v1/properties/${propId}/media/${mediaId}`,
      headers: { cookie },
    });
    expect(delMedia.statusCode).toBe(200);

    // Fetch paginated history
    const histPage1 = await app.inject({
      method: "GET",
      url: `/api/v1/properties/${propId}/history?page=1&pageSize=5`,
      headers: { cookie },
    });
    expect(histPage1.statusCode).toBe(200);
    const body1 = histPage1.json().data;
    expect(body1.pagination.total).toBe(8); // Created + Title + PriceVnd + AvailabilityStatus + Location + CustomFields + MediaAdded + MediaRemoved
    expect(body1.items).toHaveLength(5);
    expect(body1.items[0].fieldName).toBe("MediaRemoved");

    const histPage2 = await app.inject({
      method: "GET",
      url: `/api/v1/properties/${propId}/history?page=2&pageSize=5`,
      headers: { cookie },
    });
    expect(histPage2.statusCode).toBe(200);
    expect(histPage2.json().data.items).toHaveLength(3);
  });

  it("rolls back property update atomically if PropertyHistory insertion fails", async () => {
    const { app, db, cookie } = await setupApp();

    const createRes = await app.inject({
      method: "POST",
      url: "/api/v1/properties",
      headers: { cookie },
      payload: {
        title: "Original Title",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        priceVnd: 5000000000,
      },
    });
    const propId = createRes.json().data.id as string;

    const failingPropertyService = new PropertyService(db, async () => {
      throw new Error("Simulated history write failure");
    });

    await expect(
      failingPropertyService.updateProperty(propId, {
        title: "Should Rollback",
        priceVnd: 9999999999,
      }),
    ).rejects.toThrow("Simulated history write failure");

    const row = (
      await db.select().from(properties).where(eq(properties.id, propId))
    )[0]!;
    expect(row.title).toBe("Original Title");
    expect(row.priceVnd).toBe(5000000000);
  });
});
