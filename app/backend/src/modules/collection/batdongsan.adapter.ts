import {
  type RawExtractedListing,
  type SiteAdapter,
} from "./adapter.interface.js";
import { GenericHtmlAdapter } from "./generic-html.adapter.js";

const ALLOWED_BDS_HOSTS = new Set(["batdongsan.com.vn", "www.batdongsan.com.vn"]);

const NON_PROPERTY_IMAGE_PATTERNS = [
  /logo/i,
  /icon/i,
  /favicon/i,
  /avatar/i,
  /banner/i,
  /sprite/i,
  /placeholder/i,
  /\.svg(\?|$)/i,
  /\.ico(\?|$)/i,
  /doubleclick|facebook\.com\/tr|google-analytics/i,
];

function stripHtml(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeImageUrl(raw: string, baseUrl: URL): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith("data:")) return null;
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol !== "https:") return null;
    for (const key of [
      "utm_source",
      "utm_medium",
      "utm_campaign",
      "utm_term",
      "utm_content",
      "fbclid",
      "gclid",
    ]) {
      resolved.searchParams.delete(key);
    }
    const clean = resolved.toString();
    if (NON_PROPERTY_IMAGE_PATTERNS.some((p) => p.test(clean))) return null;
    return clean;
  } catch {
    return null;
  }
}

/**
 * Dedicated adapter for Batdongsan.com.vn (WP-WEB-01C).
 * Note: Live server-side fetches to batdongsan.com.vn may be blocked by Cloudflare
 * Managed Challenge (ANTI_BOT_CHALLENGE); this adapter is used for both permitted
 * server-side HTML responses and Browser Extension DOM snapshots via Canonical Ingestion.
 */
export class BatdongsanAdapter implements SiteAdapter {
  readonly id = "batdongsan-v1";
  readonly name = "Batdongsan.com.vn";
  private readonly fallback = new GenericHtmlAdapter();

  canHandle(url: URL): boolean {
    if (url.protocol !== "https:") return false;
    return ALLOWED_BDS_HOSTS.has(url.hostname.toLowerCase());
  }

  extract(html: string, url: URL): RawExtractedListing {
    const base = this.fallback.extract(html, url);
    const idMatch = url.pathname.match(/-pr(\d+)(?:\/|$)/i);
    const sourceListingId = idMatch?.[1] ?? base.sourceListingId.value;

    // Extract title from re__pr-title or h1
    const titleMatch =
      html.match(/<h1[^>]*class="[^"]*re__pr-title[^"]*"[^>]*>([\s\S]*?)<\/h1>/i) ??
      html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const titleVal = titleMatch?.[1] ? stripHtml(titleMatch[1]) : base.title.value;

    // Extract address from re__pr-short-description
    const addrMatch = html.match(
      /<span[^>]*class="[^"]*re__pr-short-description[^"]*"[^>]*>([\s\S]*?)<\/span>/i,
    );
    const addressVal = addrMatch?.[1]
      ? stripHtml(addrMatch[1])
      : base.addressRaw.value;

    // Extract price & area from re__pr-short-info-item
    let priceVal = base.priceRaw.value;
    let areaVal = base.areaRaw.value;
    const shortItems = html.matchAll(
      /<div[^>]*class="[^"]*re__pr-short-info-item[^"]*"[^>]*>([\s\S]*?)<\/div>/gi,
    );
    for (const m of shortItems) {
      const block = m[1] ?? "";
      const label = stripHtml(
        block.match(/<span[^>]*class="[^"]*title[^"]*"[^>]*>([\s\S]*?)<\/span>/i)?.[1] ?? "",
      ).toLowerCase();
      const value = stripHtml(
        block.match(/<span[^>]*class="[^"]*value[^"]*"[^>]*>([\s\S]*?)<\/span>/i)?.[1] ?? "",
      );
      if (!value) continue;
      if (!priceVal && (label.includes("mức giá") || label.includes("giá"))) {
        priceVal = value;
      }
      if (!areaVal && label.includes("diện tích")) {
        areaVal = value;
      }
    }

    // Infer transaction type from URL path only if explicit
    let txVal = base.transactionTypeRaw.value;
    if (!txVal) {
      if (url.pathname.startsWith("/ban-")) txVal = "Bán";
      else if (url.pathname.startsWith("/cho-thue-")) txVal = "Cho thuê";
    }

    // Collect listing images from data-src / src pointing to Batdongsan CDN or gallery
    const imgSet = new Set<string>(base.imageUrls);
    const imgMatches = html.matchAll(
      /<img[^>]+(?:data-src|src)=["']([^"']+)["'][^>]*>/gi,
    );
    for (const m of imgMatches) {
      const candidate = normalizeImageUrl(m[1] ?? "", url);
      if (candidate) imgSet.add(candidate);
    }

    return {
      ...base,
      adapterId: this.id,
      adapterName: this.name,
      sourceListingId: {
        value: sourceListingId,
        method: idMatch ? "meta-tag" : base.sourceListingId.method,
      },
      title: {
        value: titleVal,
        method: titleMatch ? "semantic-html" : base.title.method,
      },
      priceRaw: {
        value: priceVal,
        method: priceVal ? "semantic-html" : base.priceRaw.method,
      },
      areaRaw: {
        value: areaVal,
        method: areaVal ? "semantic-html" : base.areaRaw.method,
      },
      addressRaw: {
        value: addressVal,
        method: addrMatch ? "semantic-html" : base.addressRaw.method,
      },
      transactionTypeRaw: {
        value: txVal,
        method: txVal ? "meta-tag" : base.transactionTypeRaw.method,
      },
      contactPhoneRaw: { value: null, method: "not-found" },
      imageUrls: Array.from(imgSet).slice(0, 20),
    };
  }
}
