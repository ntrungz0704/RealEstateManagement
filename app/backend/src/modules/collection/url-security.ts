import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import net from "node:net";

export class UrlSecurityError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode: number = 400,
    public readonly upstreamStatus?: number,
    public readonly diagnostics?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "UrlSecurityError";
  }
}

export function isAntiBotChallenge(
  headers: Headers,
  bodySnippet: string,
): boolean {
  const cfMitigated = (headers.get("cf-mitigated") ?? "").toLowerCase();
  if (cfMitigated.includes("challenge")) return true;
  const lower = bodySnippet.toLowerCase();
  return (
    lower.includes("cf-browser-verification") ||
    lower.includes("/cdn-cgi/challenge-platform") ||
    lower.includes("window._cf_chl_opt") ||
    lower.includes("<title>just a moment...</title>") ||
    lower.includes("enable javascript and cookies to continue") ||
    lower.includes("captcha-delivery")
  );
}

export type DnsLookupFn = (
  hostname: string,
) => Promise<Array<{ address: string; family: number }>>;

export interface SecureFetchOptions {
  maxRedirects?: number;
  timeoutMs?: number;
  maxBytes?: number;
  dnsLookup?: DnsLookupFn;
  fetchImpl?: typeof fetch;
}

export interface SecureFetchResult {
  finalUrl: string;
  contentType: string;
  html: string;
  byteLength: number;
  redirectCount: number;
}

const DEFAULT_MAX_REDIRECTS = 5;
const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024; // 2 MB

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata",
]);

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const num = Number(part);
    if (num < 0 || num > 255) return null;
    value = (value << 8) | num;
  }
  return value >>> 0;
}

function inIpv4Cidr(ipInt: number, base: string, prefix: number): boolean {
  const baseInt = ipv4ToInt(base);
  if (baseInt === null) return false;
  const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

export function isBlockedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!ip) return true;

  // Handle IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1)
  if (ip.startsWith("::ffff:")) {
    const mapped = ip.slice("::ffff:".length);
    if (net.isIPv4(mapped)) {
      return isBlockedIp(mapped);
    }
  }

  if (net.isIPv4(ip)) {
    const ipInt = ipv4ToInt(ip);
    if (ipInt === null) return true;
    const blockedRanges: Array<[string, number]> = [
      ["0.0.0.0", 8], // Current network
      ["10.0.0.0", 8], // Private RFC1918
      ["100.64.0.0", 10], // CGNAT RFC6598
      ["127.0.0.0", 8], // Loopback
      ["169.254.0.0", 16], // Link-local & cloud metadata (169.254.169.254)
      ["172.16.0.0", 12], // Private RFC1918
      ["192.0.0.0", 24], // IETF protocol assignments
      ["192.0.2.0", 24], // TEST-NET-1
      ["192.168.0.0", 16], // Private RFC1918
      ["198.18.0.0", 15], // Benchmark
      ["198.51.100.0", 24], // TEST-NET-2
      ["203.0.113.0", 24], // TEST-NET-3
      ["224.0.0.0", 4], // Multicast
      ["240.0.0.0", 4], // Reserved & broadcast
    ];
    return blockedRanges.some(([base, prefix]) =>
      inIpv4Cidr(ipInt, base, prefix),
    );
  }

  if (net.isIPv6(ip)) {
    // Strip zone index if present
    const clean = ip.split("%")[0] ?? ip;
    if (clean === "::" || clean === "::1") return true;
    // fc00::/7 (Unique Local Address: fc.. or fd..)
    if (/^f[cd][0-9a-f]{2}:/i.test(clean)) return true;
    // fe80::/10 (Link-Local: fe8..feb)
    if (/^fe[89ab][0-9a-f]:/i.test(clean)) return true;
    // ff00::/8 (Multicast)
    if (/^ff[0-9a-f]{2}:/i.test(clean)) return true;
    // 100::/64 (Discard)
    if (clean.startsWith("100::")) return true;
    // 2001:db8::/32 (Documentation)
    if (clean.startsWith("2001:db8:")) return true;
    return false;
  }

  // Unrecognized IP format -> fail closed
  return true;
}

export function validatePublicUrl(rawUrl: string): URL {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new UrlSecurityError("URL_INVALID", "Vui lòng nhập URL hợp lệ.");
  }
  if (trimmed.length > 2048) {
    throw new UrlSecurityError(
      "URL_TOO_LONG",
      "URL vượt quá độ dài tối đa cho phép (2048 ký tự).",
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new UrlSecurityError(
      "URL_INVALID",
      "Định dạng URL không hợp lệ. Chỉ chấp nhận đường dẫn HTTP/HTTPS.",
    );
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new UrlSecurityError(
      "URL_SCHEME_FORBIDDEN",
      "Chỉ hỗ trợ giao thức http:// hoặc https://.",
    );
  }

  if (parsed.username || parsed.password) {
    throw new UrlSecurityError(
      "URL_CREDENTIALS_FORBIDDEN",
      "Không chấp nhận URL có chứa thông tin đăng nhập (username/password).",
    );
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !hostname ||
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    throw new UrlSecurityError(
      "URL_SSRF_BLOCKED",
      "Không được phép truy cập địa chỉ nội bộ hoặc máy chủ cục bộ.",
      403,
    );
  }

  if (net.isIP(hostname) !== 0 && isBlockedIp(hostname)) {
    throw new UrlSecurityError(
      "URL_SSRF_BLOCKED",
      "Không được phép truy cập địa chỉ IP nội bộ hoặc bị hạn chế.",
      403,
    );
  }

  // Strip fragment for canonical normalization
  parsed.hash = "";
  return parsed;
}

const defaultDnsLookup: DnsLookupFn = async (hostname) => {
  return dns.lookup(hostname, { all: true, verbatim: true });
};

export async function resolveAndValidateHost(
  hostname: string,
  dnsLookup: DnsLookupFn = defaultDnsLookup,
): Promise<{ address: string; family: number }> {
  const cleanHost = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const ipVersion = net.isIP(cleanHost);
  if (ipVersion !== 0) {
    if (isBlockedIp(cleanHost)) {
      throw new UrlSecurityError(
        "URL_SSRF_BLOCKED",
        "Không được phép truy cập địa chỉ IP nội bộ hoặc bị hạn chế.",
        403,
      );
    }
    return { address: cleanHost, family: ipVersion };
  }

  let records: Array<{ address: string; family: number }>;
  try {
    records = await dnsLookup(cleanHost);
  } catch {
    throw new UrlSecurityError(
      "DNS_RESOLUTION_FAILED",
      "Không thể phân giải tên miền của URL nguồn.",
      502,
    );
  }

  if (!records || records.length === 0) {
    throw new UrlSecurityError(
      "DNS_RESOLUTION_FAILED",
      "Không tìm thấy địa chỉ IP công khai cho tên miền này.",
      502,
    );
  }

  // Reject if ANY resolved record points to a blocked/private IP (blocks mixed public+private DNS)
  for (const rec of records) {
    if (isBlockedIp(rec.address)) {
      throw new UrlSecurityError(
        "URL_SSRF_BLOCKED",
        "Tên miền trỏ về địa chỉ IP nội bộ hoặc bị hạn chế.",
        403,
      );
    }
  }

  return records[0]!;
}

function pinnedNodeFetch(
  targetUrl: URL,
  pinned: { address: string; family: number },
  timeoutMs: number,
  maxBytes: number,
): Promise<Response> {
  return new Promise((resolve, reject) => {
    const isHttps = targetUrl.protocol === "https:";
    const transport = isHttps ? https : http;
    const req = transport.request(
      {
        protocol: targetUrl.protocol,
        hostname: targetUrl.hostname,
        port: targetUrl.port || (isHttps ? 443 : 80),
        path: `${targetUrl.pathname}${targetUrl.search}`,
        method: "GET",
        timeout: timeoutMs,
        headers: {
          Host: targetUrl.host,
          "User-Agent":
            "RealEstateManagement-LocalCRM/1.0 (+single-url-preview)",
          Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
          "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.5",
        },
        // Pin socket connection to the exact pre-validated IP (prevents TOCTOU DNS rebinding)
        lookup: (_host, _opts, cb) => {
          cb(null, pinned.address, pinned.family);
        },
        ...(isHttps
          ? {
              servername: targetUrl.hostname,
              rejectUnauthorized: true,
            }
          : {}),
      },
      (res) => {
        const status = res.statusCode ?? 502;
        const headers = new Headers();
        for (const [k, v] of Object.entries(res.headers)) {
          if (Array.isArray(v)) {
            for (const item of v) headers.append(k, item);
          } else if (typeof v === "string") {
            headers.set(k, v);
          }
        }

        if (status >= 300 && status < 400) {
          res.resume();
          resolve(new Response(null, { status, headers }));
          return;
        }

        const chunks: Buffer[] = [];
        let totalBytes = 0;
        let aborted = false;

        res.on("data", (chunk: Buffer) => {
          if (aborted) return;
          totalBytes += chunk.byteLength;
          if (totalBytes > maxBytes) {
            aborted = true;
            req.destroy();
            reject(
              new UrlSecurityError(
                "RESPONSE_TOO_LARGE",
                "Nội dung trang web vượt quá giới hạn dung lượng cho phép.",
                413,
              ),
            );
            return;
          }
          chunks.push(chunk);
        });

        res.on("end", () => {
          if (aborted) return;
          resolve(new Response(Buffer.concat(chunks), { status, headers }));
        });

        res.on("error", (err) => {
          if (aborted) return;
          reject(
            new UrlSecurityError(
              "CONNECTION_FAILED",
              "Không thể đọc dữ liệu từ website nguồn do lỗi kết nối mạng.",
              502,
              undefined,
              { reason: err instanceof Error ? err.message : "stream_error" },
            ),
          );
        });
      },
    );

    req.on("timeout", () => {
      req.destroy();
      reject(
        new UrlSecurityError(
          "FETCH_TIMEOUT",
          "Hết thời gian chờ khi kết nối tới website nguồn.",
          504,
          undefined,
          { timeoutMs },
        ),
      );
    });

    req.on("error", (err) => {
      if (err instanceof UrlSecurityError) {
        reject(err);
        return;
      }
      const errCode =
        err && typeof err === "object" && "code" in err
          ? String((err as { code?: unknown }).code)
          : "socket_error";
      reject(
        new UrlSecurityError(
          "CONNECTION_FAILED",
          "Không thể kết nối tới website nguồn (lỗi mạng/TLS).",
          502,
          undefined,
          { errorCode: errCode },
        ),
      );
    });

    req.end();
  });
}

export async function secureFetchHtml(
  rawUrl: string,
  options: SecureFetchOptions = {},
): Promise<SecureFetchResult> {
  const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const dnsLookup = options.dnsLookup ?? defaultDnsLookup;
  const fetchImpl = options.fetchImpl;

  let currentUrl = validatePublicUrl(rawUrl);
  const visitedUrls = new Set<string>([currentUrl.toString()]);
  let redirectCount = 0;

  while (true) {
    const pinned = await resolveAndValidateHost(currentUrl.hostname, dnsLookup);

    let response: Response;
    if (fetchImpl) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        response = await fetchImpl(currentUrl.toString(), {
          method: "GET",
          redirect: "manual",
          signal: controller.signal,
          headers: {
            "User-Agent":
              "RealEstateManagement-LocalCRM/1.0 (+single-url-preview)",
            Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
            "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.5",
          },
        });
      } catch (err: unknown) {
        clearTimeout(timer);
        if (err instanceof Error && err.name === "AbortError") {
          throw new UrlSecurityError(
            "FETCH_TIMEOUT",
            "Hết thời gian chờ khi kết nối tới website nguồn.",
            504,
            undefined,
            { timeoutMs },
          );
        }
        throw new UrlSecurityError(
          "CONNECTION_FAILED",
          "Không thể kết nối tới website nguồn (lỗi mạng/TLS).",
          502,
          undefined,
          { errorName: err instanceof Error ? err.name : "unknown" },
        );
      } finally {
        clearTimeout(timer);
      }
    } else {
      response = await pinnedNodeFetch(currentUrl, pinned, timeoutMs, maxBytes);
    }

    // Handle 3xx redirects manually with full SSRF re-validation
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        throw new UrlSecurityError(
          "REDIRECT_INVALID",
          "Website nguồn trả về chuyển hướng không hợp lệ.",
          502,
        );
      }
      redirectCount += 1;
      if (redirectCount > maxRedirects) {
        throw new UrlSecurityError(
          "REDIRECT_LIMIT_EXCEEDED",
          "Website nguồn chuyển hướng quá số lần cho phép.",
          502,
        );
      }
      let nextUrl: URL;
      try {
        nextUrl = validatePublicUrl(new URL(location, currentUrl).toString());
      } catch (err) {
        if (err instanceof UrlSecurityError) throw err;
        throw new UrlSecurityError(
          "REDIRECT_INVALID",
          "Đích chuyển hướng không hợp lệ.",
          502,
        );
      }
      if (visitedUrls.has(nextUrl.toString())) {
        throw new UrlSecurityError(
          "REDIRECT_LOOP",
          "Phát hiện vòng lặp chuyển hướng từ website nguồn.",
          502,
        );
      }
      visitedUrls.add(nextUrl.toString());
      currentUrl = nextUrl;
      continue;
    }

    if (!response.ok) {
      let snippet = "";
      try {
        snippet = (await response.text()).slice(0, 8192);
      } catch {
        snippet = "";
      }
      const diag = {
        upstreamStatus: response.status,
        server: response.headers.get("server") ?? undefined,
        cfMitigated: response.headers.get("cf-mitigated") ?? undefined,
        contentType: response.headers.get("content-type") ?? undefined,
      };
      if (isAntiBotChallenge(response.headers, snippet)) {
        throw new UrlSecurityError(
          "ANTI_BOT_CHALLENGE",
          "Website nguồn đang bật cơ chế chống truy cập tự động (Cloudflare/CAPTCHA). Hệ thống không vượt rào bảo mật; vui lòng mở tin trực tiếp trên trình duyệt hoặc nhập thủ công / dùng Import Excel.",
          422,
          response.status,
          diag,
        );
      }
      if (response.status === 429) {
        throw new UrlSecurityError(
          "RATE_LIMITED",
          "Website nguồn đang giới hạn tốc độ truy cập (HTTP 429). Vui lòng thử lại sau ít phút.",
          429,
          response.status,
          diag,
        );
      }
      if (response.status === 401 || response.status === 403) {
        throw new UrlSecurityError(
          "HTTP_ACCESS_DENIED",
          `Website nguồn từ chối quyền truy cập tự động (HTTP ${response.status}). Vui lòng kiểm tra trên trình duyệt hoặc nhập thủ công.`,
          422,
          response.status,
          diag,
        );
      }
      throw new UrlSecurityError(
        "HTTP_ERROR",
        `Website nguồn trả về lỗi HTTP ${response.status}.`,
        502,
        response.status,
        diag,
      );
    }

    const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
    if (
      !contentType.includes("text/html") &&
      !contentType.includes("application/xhtml+xml")
    ) {
      throw new UrlSecurityError(
        "UNSUPPORTED_CONTENT_TYPE",
        "URL không trả về nội dung trang web HTML hợp lệ.",
        422,
      );
    }

    const contentLengthHeader = response.headers.get("content-length");
    if (contentLengthHeader) {
      const declaredSize = Number(contentLengthHeader);
      if (Number.isFinite(declaredSize) && declaredSize > maxBytes) {
        throw new UrlSecurityError(
          "RESPONSE_TOO_LARGE",
          "Nội dung trang web vượt quá giới hạn dung lượng cho phép.",
          413,
        );
      }
    }

    // Stream-read body with strict byte cap
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    if (response.body) {
      const reader = response.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > maxBytes) {
            await reader.cancel().catch(() => undefined);
            throw new UrlSecurityError(
              "RESPONSE_TOO_LARGE",
              "Nội dung trang web vượt quá giới hạn dung lượng cho phép.",
              413,
            );
          }
          chunks.push(value);
        }
      }
    } else {
      const text = await response.text();
      const buf = Buffer.from(text, "utf8");
      totalBytes = buf.byteLength;
      if (totalBytes > maxBytes) {
        throw new UrlSecurityError(
          "RESPONSE_TOO_LARGE",
          "Nội dung trang web vượt quá giới hạn dung lượng cho phép.",
          413,
        );
      }
      chunks.push(buf);
    }

    const html = Buffer.concat(chunks).toString("utf8").trim();
    if (!html) {
      throw new UrlSecurityError(
        "EMPTY_HTML",
        "Trang web nguồn không có nội dung HTML để trích xuất.",
        422,
      );
    }

    if (isAntiBotChallenge(response.headers, html.slice(0, 8192))) {
      throw new UrlSecurityError(
        "ANTI_BOT_CHALLENGE",
        "Website nguồn trả về trang xác minh chống truy cập tự động (Cloudflare/CAPTCHA). Hệ thống không vượt rào bảo mật; vui lòng mở tin trên trình duyệt hoặc nhập thủ công.",
        422,
        response.status,
        {
          upstreamStatus: response.status,
          server: response.headers.get("server") ?? undefined,
        },
      );
    }

    return {
      finalUrl: currentUrl.toString(),
      contentType,
      html,
      byteLength: totalBytes,
      redirectCount,
    };
  }
}
