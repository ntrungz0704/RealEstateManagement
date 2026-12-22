import { describe, it, expect } from "vitest";
import {
  secureFetchHtml,
  UrlSecurityError,
} from "../src/modules/collection/url-security.js";
import {
  CollectionError,
  CollectionService,
} from "../src/modules/collection/collection.service.js";
import type { SiteAdapter } from "../src/modules/collection/site-adapter.js";

const mockPublicDns = async () => [{ address: "93.184.216.34", family: 4 }];

describe("WP-WEB-01B Phase 2 — Fetch & Parse Error Classification", () => {
  it("classifies network/socket failure as CONNECTION_FAILED", async () => {
    await expect(
      secureFetchHtml("https://example.com/listing", {
        dnsLookup: mockPublicDns,
        fetchImpl: async () => {
          throw new TypeError("fetch failed");
        },
      }),
    ).rejects.toMatchObject({
      code: "CONNECTION_FAILED",
      statusCode: 502,
    });
  });

  it("classifies AbortError timeout as FETCH_TIMEOUT", async () => {
    await expect(
      secureFetchHtml("https://example.com/slow", {
        dnsLookup: mockPublicDns,
        timeoutMs: 50,
        fetchImpl: async () => {
          const err = new Error("aborted");
          err.name = "AbortError";
          throw err;
        },
      }),
    ).rejects.toMatchObject({
      code: "FETCH_TIMEOUT",
      statusCode: 504,
    });
  });

  it("classifies Cloudflare 403 challenge as ANTI_BOT_CHALLENGE with upstreamStatus 403", async () => {
    let caught: unknown;
    try {
      await secureFetchHtml("https://batdongsan.com.vn/test-listing", {
        dnsLookup: mockPublicDns,
        fetchImpl: async () =>
          new Response(
            `<!DOCTYPE html><html><head><title>Just a moment...</title></head><body>Enable JavaScript and cookies to continue</body></html>`,
            {
              status: 403,
              headers: {
                "content-type": "text/html; charset=UTF-8",
                server: "cloudflare",
                "cf-mitigated": "challenge",
              },
            },
          ),
      });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(UrlSecurityError);
    const err = caught as UrlSecurityError;
    expect(err.code).toBe("ANTI_BOT_CHALLENGE");
    expect(err.statusCode).toBe(422);
    expect(err.upstreamStatus).toBe(403);
    expect(err.message).toContain("Cloudflare/CAPTCHA");
  });

  it("classifies HTTP 403 without challenge markers as HTTP_ACCESS_DENIED", async () => {
    await expect(
      secureFetchHtml("https://example.com/private", {
        dnsLookup: mockPublicDns,
        fetchImpl: async () =>
          new Response("<html><body>Forbidden</body></html>", {
            status: 403,
            headers: { "content-type": "text/html" },
          }),
      }),
    ).rejects.toMatchObject({
      code: "HTTP_ACCESS_DENIED",
      statusCode: 422,
      upstreamStatus: 403,
    });
  });

  it("classifies HTTP 429 as RATE_LIMITED", async () => {
    await expect(
      secureFetchHtml("https://example.com/busy", {
        dnsLookup: mockPublicDns,
        fetchImpl: async () =>
          new Response("Too Many Requests", {
            status: 429,
            headers: { "content-type": "text/plain" },
          }),
      }),
    ).rejects.toMatchObject({
      code: "RATE_LIMITED",
      statusCode: 429,
      upstreamStatus: 429,
    });
  });

  it("classifies unexpected adapter extraction failure as PARSE_FAILED", async () => {
    const svc = new CollectionService(
      {} as never,
      { evaluate: async () => ({ decision: "NEW" }) } as never,
      {
        dnsLookup: mockPublicDns,
        fetchImpl: async () =>
          new Response("<html><body><h1>Listing</h1></body></html>", {
            status: 200,
            headers: { "content-type": "text/html" },
          }),
      },
    );
    const brokenAdapter: SiteAdapter = {
      id: "broken-test-adapter",
      name: "Broken Adapter",
      canHandle: (u) => u.hostname === "broken.example.com",
      extract: () => {
        throw new Error("unexpected DOM parse error");
      },
    };
    svc.getAdapterRegistry().register(brokenAdapter);

    let caught: unknown;
    try {
      await svc.scanUrl("https://broken.example.com/item");
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(CollectionError);
    expect((caught as CollectionError).code).toBe("PARSE_FAILED");
    expect((caught as CollectionError).statusCode).toBe(422);
  });
});
