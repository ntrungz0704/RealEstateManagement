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

export interface ScanUrlResponse {
  finalUrl: string;
  adapterId: string;
  adapterName: string;
  extracted: {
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
  };
  normalized: {
    title: string | null;
    transactionType: "SALE" | "RENT" | null;
    propertyTypeCode: string | null;
    priceVnd: number | null;
    areaSqm: number | null;
    province: string | null;
    district: string | null;
    ward: string | null;
    street: string | null;
    fullAddress: string | null;
    notes: string | null;
    contactName: string | null;
    contactPhone: string | null;
    sourceUrl: string;
    sourceListingId: string | null;
    imageUrls: string[];
  };
  hasExtractedData: boolean;
  duplicate: {
    classification: "HIGH" | "MEDIUM" | "LOW";
    score: number | null;
    reason: string;
    signals: string[];
    candidate: {
      propertyId: string;
      code: string;
      title: string;
      priceVnd: number | null;
      areaSqm: number | null;
      availabilityStatus: string;
    } | null;
  };
}

export interface ConfirmCreatePayload {
  sourceUrl: string;
  sourceId?: string | null;
  title: string;
  transactionType: "SALE" | "RENT";
  propertyTypeCode: string;
  priceVnd?: number | null;
  areaSqm?: number | null;
  province?: string | null;
  district?: string | null;
  ward?: string | null;
  street?: string | null;
  fullAddress?: string | null;
  notes?: string | null;
  rawExtracted?: Record<string, unknown> | null;
  approvedImageUrls?: string[];
  idempotencyKey?: string | null;
}

export async function exportScanToExcel(payload: {
  sourceUrl: string;
  sourceWebsite?: string | null;
  sourceListingId?: string | null;
  adapterName?: string | null;
  title: string;
  transactionType?: string | null;
  propertyTypeCode?: string | null;
  priceVnd?: number | null;
  areaSqm?: number | null;
  province?: string | null;
  district?: string | null;
  ward?: string | null;
  fullAddress?: string | null;
  notes?: string | null;
  imageUrls?: string[];
  rawExtracted?: Record<string, unknown> | null;
  evidence?: unknown[];
}): Promise<Blob> {
  const res = await fetch("/api/v1/collection/export-xlsx", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error("Không thể xuất file Excel (.xlsx).");
  }
  return await res.blob();
}

export interface ConfirmLinkPayload {
  sourceUrl: string;
  sourceId?: string | null;
  propertyId: string;
  rawExtracted?: Record<string, unknown> | null;
  normalizedPayload?: Record<string, unknown> | null;
  approvedImageUrls?: string[];
  idempotencyKey?: string | null;
}

async function apiPost<T>(path: string, payload: unknown): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const body = (await response.json()) as {
    ok?: boolean;
    data?: T;
    error?: { code?: string; message?: string };
  };
  if (!response.ok || body.ok === false || !body.data) {
    throw new Error(
      body.error?.message ?? `Yêu cầu thất bại (${response.status}).`,
    );
  }
  return body.data;
}

export function scanCollectionUrl(url: string): Promise<ScanUrlResponse> {
  return apiPost<ScanUrlResponse>("/api/v1/collection/scan", { url });
}

export function confirmCreateFromUrl(payload: ConfirmCreatePayload): Promise<{
  propertyId: string;
  propertyCode: string;
  sourceRecordId: string;
  idempotentReplay: boolean;
}> {
  return apiPost("/api/v1/collection/confirm-create", payload);
}

export function confirmLinkFromUrl(payload: ConfirmLinkPayload): Promise<{
  propertyId: string;
  sourceRecordId: string;
  idempotentReplay: boolean;
}> {
  return apiPost("/api/v1/collection/confirm-link", payload);
}
