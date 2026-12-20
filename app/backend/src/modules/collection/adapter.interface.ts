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

export interface RawExtractedListing {
  adapterId: string;
  adapterName: string;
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
  canHandle(url: URL): boolean;
  extract(html: string, url: URL): RawExtractedListing;
}

export class AdapterRegistry {
  private readonly adapters: SiteAdapter[] = [];

  constructor(private readonly fallbackAdapter: SiteAdapter) {}

  register(adapter: SiteAdapter): void {
    this.adapters.push(adapter);
  }

  resolve(url: URL): SiteAdapter {
    for (const adapter of this.adapters) {
      if (adapter.canHandle(url)) {
        return adapter;
      }
    }
    return this.fallbackAdapter;
  }

  listAdapters(): Array<{ id: string; name: string }> {
    return [
      ...this.adapters.map((a) => ({ id: a.id, name: a.name })),
      { id: this.fallbackAdapter.id, name: this.fallbackAdapter.name },
    ];
  }
}
