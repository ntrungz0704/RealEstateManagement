import { describe, expect, it } from "vitest";
import {
  isBlockedIp,
  secureFetchHtml,
  UrlSecurityError,
  validatePublicUrl,
} from "../src/modules/collection/url-security.js";

describe("WP-08 Security — URL Validation & SSRF Protection", () => {
  it("blocks localhost, loopback, private IPv4/IPv6, link-local, and cloud metadata IPs", () => {
    const blockedIps = [
      "127.0.0.1",
      "127.255.255.254",
      "10.0.0.1",
      "172.16.0.1",
      "192.168.1.10",
      "169.254.169.254",
      "100.64.0.1",
      "0.0.0.0",
      "224.0.0.1",
      "::1",
      "::",
      "fc00::1",
      "fd12:3456::1",
      "fe80::1",
      "ff02::1",
      "::ffff:127.0.0.1",
      "::ffff:169.254.169.254",
    ];
    for (const ip of blockedIps) {
      expect(isBlockedIp(ip), `Expected ${ip} to be blocked`).toBe(true);
    }
    expect(isBlockedIp("93.184.216.34")).toBe(false);
    expect(isBlockedIp("2606:2800:220:1:248:1893:25c8:1946")).toBe(false);
  });

  it("rejects forbidden schemes, credentials in URL, localhost, and metadata hostnames", () => {
    const badUrls = [
      "file:///etc/passwd",
      "ftp://example.com/file",
      "javascript:alert(1)",
      "https://user:pass@example.com/listing",
      "http://localhost:3001/api/v1/health",
      "http://sub.localhost/test",
      "http://127.0.0.1:8080/admin",
      "http://[::1]:3000/",
      "http://169.254.169.254/latest/meta-data/",
      "http://metadata.google.internal/computeMetadata/v1/",
    ];
    for (const u of badUrls) {
      expect(() => validatePublicUrl(u), `Expected ${u} to throw`).toThrow(
        UrlSecurityError,
      );
    }
  });

  it("blocks DNS resolving to a private IP, mixed public+private DNS, and DNS rebinding sequence", async () => {
    await expect(
      secureFetchHtml("https://evil.example.com/listing", {
        dnsLookup: async () => [{ address: "192.168.1.50", family: 4 }],
      }),
    ).rejects.toMatchObject({ code: "URL_SSRF_BLOCKED" });

    // Mixed public + private records must fail closed
    await expect(
      secureFetchHtml("https://mixed.example.com/listing", {
        dnsLookup: async () => [
          { address: "93.184.216.34", family: 4 },
          { address: "10.0.0.5", family: 4 },
        ],
      }),
    ).rejects.toMatchObject({ code: "URL_SSRF_BLOCKED" });

    // DNS rebinding across redirect: 1st hop public, 2nd hop resolves to private IP
    let calls = 0;
    await expect(
      secureFetchHtml("https://rebind.example.com/step1", {
        dnsLookup: async () => {
          calls += 1;
          return calls === 1
            ? [{ address: "93.184.216.34", family: 4 }]
            : [{ address: "127.0.0.1", family: 4 }];
        },
        fetchImpl: async () =>
          new Response(null, {
            status: 302,
            headers: { location: "https://rebind.example.com/step2" },
          }),
      }),
    ).rejects.toMatchObject({ code: "URL_SSRF_BLOCKED" });
  });

  it("blocks redirect to localhost/private IP and detects redirect loops", async () => {
    const publicDns = async () => [{ address: "93.184.216.34", family: 4 }];

    await expect(
      secureFetchHtml("https://public.example.com/start", {
        dnsLookup: publicDns,
        fetchImpl: async () =>
          new Response(null, {
            status: 302,
            headers: { location: "http://127.0.0.1:3001/secret" },
          }),
      }),
    ).rejects.toMatchObject({ code: "URL_SSRF_BLOCKED" });

    await expect(
      secureFetchHtml("https://public.example.com/a", {
        dnsLookup: publicDns,
        fetchImpl: async (input) => {
          const u = String(input);
          return new Response(null, {
            status: 302,
            headers: {
              location: u.endsWith("/a")
                ? "https://public.example.com/b"
                : "https://public.example.com/a",
            },
          });
        },
      }),
    ).rejects.toMatchObject({ code: "REDIRECT_LOOP" });
  });

  it("rejects non-HTML content-type and oversized HTML responses", async () => {
    const publicDns = async () => [{ address: "93.184.216.34", family: 4 }];

    await expect(
      secureFetchHtml("https://public.example.com/api.json", {
        dnsLookup: publicDns,
        fetchImpl: async () =>
          new Response('{"ok":true}', {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
      }),
    ).rejects.toMatchObject({ code: "UNSUPPORTED_CONTENT_TYPE" });

    await expect(
      secureFetchHtml("https://public.example.com/huge", {
        dnsLookup: publicDns,
        maxBytes: 128,
        fetchImpl: async () =>
          new Response("<html><body>" + "A".repeat(300) + "</body></html>", {
            status: 200,
            headers: { "content-type": "text/html; charset=utf-8" },
          }),
      }),
    ).rejects.toMatchObject({ code: "RESPONSE_TOO_LARGE" });
  });
});
