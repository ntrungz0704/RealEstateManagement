import { describe, expect, it } from "vitest";
import {
  AdapterRegistry,
  detectBlockedPage,
  type SiteAdapter,
} from "../src/modules/collection/adapter.interface.js";
import { GenericHtmlAdapter } from "../src/modules/collection/generic-html.adapter.js";

describe("WP-WEB-01A — Multi-Website Adapter Architecture & Compliance Guards", () => {
  it("resolves domain-specific adapter before falling back to GenericHtmlAdapter and exposes versioned manifests", () => {
    const fallback = new GenericHtmlAdapter();
    const registry = new AdapterRegistry(fallback);

    const mockSiteAdapter: SiteAdapter = {
      id: "pilot-site-vn",
      name: "Pilot Site VN Adapter",
      version: "1.2.0",
      manifest: {
        id: "pilot-site-vn",
        name: "Pilot Site VN Adapter",
        version: "1.2.0",
        supportedDomains: ["pilot-site.vn"],
        supportedPageTypes: ["LISTING_DETAIL"],
        extractionStrategies: ["json-ld", "open-graph"],
        capabilities: {
          imageDiscovery: true,
          structuredData: true,
          pagination: false,
        },
        requiresAuth: false,
      },
      canHandle: (url) => url.hostname.endsWith("pilot-site.vn"),
      extract: (html, url) => fallback.extract(html, url),
    };

    registry.register(mockSiteAdapter);

    expect(registry.resolve(new URL("https://pilot-site.vn/ban-nha-123")).id).toBe(
      "pilot-site-vn",
    );
    expect(registry.resolve(new URL("https://other-site.vn/listing")).id).toBe(
      fallback.id,
    );

    const manifests = registry.listManifests();
    expect(manifests.map((m) => `${m.id}@${m.version}`)).toEqual([
      "pilot-site-vn@1.2.0",
      `${fallback.id}@1.0.0`,
    ]);
  });

  it("detects Cloudflare, CAPTCHA, and login walls cleanly without bypassing", () => {
    expect(
      detectBlockedPage(
        "<html><title>Just a moment...</title><script src='https://challenges.cloudflare.com/turnstile'></script></html>",
      ),
    ).toBe("CLOUDFLARE_CHALLENGE");

    expect(
      detectBlockedPage(
        "<html><div class='g-recaptcha'>Verify you are human</div></html>",
      ),
    ).toBe("CAPTCHA_REQUIRED");

    expect(
      detectBlockedPage(
        "<html><form><h1>Đăng nhập</h1><input type='password' /></form></html>",
      ),
    ).toBe("LOGIN_REQUIRED");

    expect(
      detectBlockedPage(
        "<html><head><title>Bán nhà Tân Bình</title></head><body><h1>Nhà phố 80m2</h1></body></html>",
      ),
    ).toBeNull();
  });
});
