export interface FieldProvenance<T = string> {
  value: T | null;
  method:
    | "json-ld"
    | "open-graph"
    | "meta-tag"
    | "semantic-html"
    | "text-pattern"
    | "not-found";
  sourceLocation?: string;
}

export interface AdapterManifest {
  id: string;
  name: string;
  version: string;
  supportedDomains: string[];
  supportedPageTypes: Array<"LISTING_DETAIL" | "SEARCH_RESULTS">;
  extractionStrategies: Array<
    "json-ld" | "open-graph" | "meta-tag" | "semantic-html" | "text-pattern"
  >;
  capabilities: {
    imageDiscovery: boolean;
    structuredData: boolean;
    pagination: boolean;
  };
  requiresAuth: false;
}

export type PageBlockReason =
  | "CLOUDFLARE_CHALLENGE"
  | "CAPTCHA_REQUIRED"
  | "LOGIN_REQUIRED"
  | null;

/**
 * Detects anti-bot, CAPTCHA, Cloudflare, or login gates on fetched HTML.
 * Strict policy: NEVER bypass access controls; halt cleanly and report block reason.
 */
export function detectBlockedPage(html: string): PageBlockReason {
  if (!html) return null;
  if (
    /cf-browser-verification|challenges\.cloudflare\.com|Just a moment\.\.\./i.test(
      html,
    )
  ) {
    return "CLOUDFLARE_CHALLENGE";
  }
  if (/g-recaptcha|h-captcha|cf-turnstile|verify you are human/i.test(html)) {
    return "CAPTCHA_REQUIRED";
  }
  if (
    /<input[^>]+type=["']password["']/i.test(html) &&
    /(đăng nhập|sign in|log in)/i.test(html) &&
    !/application\/ld\+json/i.test(html)
  ) {
    return "LOGIN_REQUIRED";
  }
  return null;
}

export interface RawExtractedListing {
  adapterId: string;
  adapterName: string;
  adapterVersion?: string;
  sourceUrl: string;
  title: FieldProvenance<string>;
  description: FieldProvenance<string>;
  priceRaw: FieldProvenance<string>;
  areaRaw: FieldProvenance<string>;
  transactionTypeRaw: FieldProvenance<string>;
  propertyTypeRaw: FieldProvenance<string>;
  addressRaw: FieldProvenance<string>;
  provinceRaw: FieldProvenance<string>;
  districtRaw: FieldProvenance<string>;
  wardRaw: FieldProvenance<string>;
  streetRaw: FieldProvenance<string>;
  contactNameRaw: FieldProvenance<string>;
  contactPhoneRaw: FieldProvenance<string>;
  sourceListingId: FieldProvenance<string>;
  imageUrls: string[];
}

export interface SiteAdapter {
  readonly id: string;
  readonly name: string;
  readonly version?: string;
  readonly manifest?: AdapterManifest;
  canHandle(url: URL): boolean;
  extract(html: string, url: URL): RawExtractedListing;
}

export class AdapterRegistry {
  private readonly adapters: SiteAdapter[] = [];

  constructor(private readonly fallbackAdapter: SiteAdapter) {}

  register(adapter: SiteAdapter): void {
    const existingIdx = this.adapters.findIndex((a) => a.id === adapter.id);
    if (existingIdx >= 0) {
      this.adapters[existingIdx] = adapter;
    } else {
      this.adapters.push(adapter);
    }
  }

  resolve(url: URL): SiteAdapter {
    for (const adapter of this.adapters) {
      if (adapter.canHandle(url)) {
        return adapter;
      }
    }
    return this.fallbackAdapter;
  }

  listAdapters(): Array<{ id: string; name: string; version: string }> {
    return [
      ...this.adapters.map((a) => ({
        id: a.id,
        name: a.name,
        version: a.manifest?.version ?? a.version ?? "1.0.0",
      })),
      {
        id: this.fallbackAdapter.id,
        name: this.fallbackAdapter.name,
        version:
          this.fallbackAdapter.manifest?.version ??
          this.fallbackAdapter.version ??
          "1.0.0",
      },
    ];
  }

  listManifests(): AdapterManifest[] {
    const toManifest = (a: SiteAdapter): AdapterManifest =>
      a.manifest ?? {
        id: a.id,
        name: a.name,
        version: a.version ?? "1.0.0",
        supportedDomains: ["*"],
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
    return [
      ...this.adapters.map(toManifest),
      toManifest(this.fallbackAdapter),
    ];
  }
}
