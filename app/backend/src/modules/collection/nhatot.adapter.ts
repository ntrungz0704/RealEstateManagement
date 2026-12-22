import type {
  AdapterManifest,
  FieldProvenance,
  RawExtractedListing,
  SiteAdapter,
} from "./adapter.interface.js";
import { GenericHtmlAdapter } from "./generic-html.adapter.js";
import { normalizeExternalImageUrl } from "../property/propertyImage.service.js";

const ALLOWED_NHATOT_HOSTS = new Set([
  "nhatot.com",
  "www.nhatot.com",
  "nha.chotot.com",
]);

const NON_PROPERTY_IMAGE_REGEX =
  /(logo|icon|avatar|sprite|badge|banner|favicon|pixel|placeholder|default-avatar|static\/img\/brand)/i;

function notFound(): FieldProvenance<string> {
  return { value: null, method: "not-found" };
}

function asCleanString(val: unknown): string | null {
  if (typeof val === "string") {
    const t = val.trim();
    return t.length > 0 ? t : null;
  }
  if (typeof val === "number" && Number.isFinite(val)) {
    return String(val);
  }
  return null;
}

function extractNextDataAd(html: string): Record<string, unknown> | null {
  const match = html.match(
    /<script[^>]+id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i,
  );
  if (!match?.[1]) return null;
  try {
    const parsed = JSON.parse(match[1]) as Record<string, unknown>;
    const props = parsed.props as Record<string, unknown> | undefined;
    const pageProps = props?.pageProps as Record<string, unknown> | undefined;
    const initialState = pageProps?.initialState as Record<string, unknown> | undefined;
    const adView = initialState?.adView as Record<string, unknown> | undefined;
    const adInfo = adView?.adInfo as Record<string, unknown> | undefined;
    const ad = (adInfo?.ad ?? pageProps?.ad ?? adView?.ad) as
      | Record<string, unknown>
      | undefined;
    return ad && typeof ad === "object" ? ad : null;
  } catch {
    return null;
  }
}

function filterAndNormalizeListingImages(rawUrls: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of rawUrls) {
    if (!raw || NON_PROPERTY_IMAGE_REGEX.test(raw)) continue;
    const norm = normalizeExternalImageUrl(raw);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push(norm);
    if (out.length >= 20) break;
  }
  return out;
}

export class NhaTotAdapter implements SiteAdapter {
  readonly id = "nhatot-v1";
  readonly name = "Nhà Tốt (nhatot.com)";
  readonly version = "1.0.0";
  readonly manifest: AdapterManifest = {
    id: this.id,
    name: this.name,
    version: this.version,
    supportedDomains: ["nhatot.com", "www.nhatot.com", "nha.chotot.com"],
    supportedPageTypes: ["LISTING_DETAIL"],
    extractionStrategies: [
      "json-ld",
      "open-graph",
      "meta-tag",
      "semantic-html",
      "text-pattern",
    ],
    capabilities: {
      imageDiscovery: true,
      structuredData: true,
      pagination: false,
    },
    requiresAuth: false,
  };

  private readonly fallback = new GenericHtmlAdapter();

  canHandle(url: URL): boolean {
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    return ALLOWED_NHATOT_HOSTS.has(host);
  }

  extract(html: string, url: URL): RawExtractedListing {
    const base = this.fallback.extract(html, url);
    const ad = extractNextDataAd(html);

    const pick = (
      val: unknown,
      fallbackField: FieldProvenance<string>,
      sourceLocation: string,
    ): FieldProvenance<string> => {
      const str = asCleanString(val);
      if (str) {
        return { value: str, method: "json-ld", sourceLocation };
      }
      return fallbackField;
    };

    // Extract listing ID from __NEXT_DATA__ or URL path (e.g. /123456789.htm)
    let listingId: FieldProvenance<string> = base.sourceListingId;
    const adListId = asCleanString(ad?.list_id ?? ad?.ad_id);
    if (adListId) {
      listingId = {
        value: adListId,
        method: "json-ld",
        sourceLocation: "__NEXT_DATA__.ad.list_id",
      };
    } else if (!listingId.value) {
      const urlIdMatch = url.pathname.match(/\/(\d{6,15})\.htm/i);
      if (urlIdMatch?.[1]) {
        listingId = {
          value: urlIdMatch[1],
          method: "text-pattern",
          sourceLocation: "url.pathname",
        };
      }
    }

    // Transaction type from ad.type ('s' = SALE, 'u' = RENT) or fallback
    let txType = base.transactionTypeRaw;
    if (ad?.type === "s") {
      txType = { value: "Bán", method: "json-ld", sourceLocation: "__NEXT_DATA__.ad.type" };
    } else if (ad?.type === "u") {
      txType = { value: "Cho thuê", method: "json-ld", sourceLocation: "__NEXT_DATA__.ad.type" };
    }

    // Collect listing-specific images from __NEXT_DATA__.ad.images first, then fallback
    const candidateImages: string[] = [];
    if (Array.isArray(ad?.images)) {
      for (const img of ad.images) {
        if (typeof img === "string") candidateImages.push(img);
      }
    }
    for (const img of base.imageUrls) {
      candidateImages.push(img);
    }

    return {
      adapterId: this.id,
      adapterName: this.name,
      adapterVersion: this.version,
      sourceUrl: url.toString(),
      title: pick(ad?.subject, base.title, "__NEXT_DATA__.ad.subject"),
      description: pick(ad?.body, base.description, "__NEXT_DATA__.ad.body"),
      priceRaw: pick(
        ad?.price_string ?? ad?.price,
        base.priceRaw,
        "__NEXT_DATA__.ad.price_string",
      ),
      areaRaw: pick(ad?.size, base.areaRaw, "__NEXT_DATA__.ad.size"),
      transactionTypeRaw: txType,
      propertyTypeRaw: pick(
        ad?.category_name,
        base.propertyTypeRaw,
        "__NEXT_DATA__.ad.category_name",
      ),
      addressRaw: pick(ad?.address, base.addressRaw, "__NEXT_DATA__.ad.address"),
      provinceRaw: pick(
        ad?.region_name,
        base.provinceRaw,
        "__NEXT_DATA__.ad.region_name",
      ),
      districtRaw: pick(
        ad?.area_name,
        base.districtRaw,
        "__NEXT_DATA__.ad.area_name",
      ),
      wardRaw: pick(ad?.ward_name, base.wardRaw, "__NEXT_DATA__.ad.ward_name"),
      streetRaw: pick(
        ad?.street_name,
        base.streetRaw,
        "__NEXT_DATA__.ad.street_name",
      ),
      contactNameRaw: pick(
        ad?.account_name,
        base.contactNameRaw,
        "__NEXT_DATA__.ad.account_name",
      ),
      contactPhoneRaw: notFound(), // Never bypass masked phone numbers
      sourceListingId: listingId,
      imageUrls: filterAndNormalizeListingImages(candidateImages),
    };
  }
}
