export class PropertyApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "PropertyApiError";
  }
}

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const hasBody = init?.body !== undefined && init?.body !== null;
  const response = await fetch(url, {
    credentials: "include",
    ...init,
    headers: {
      ...(hasBody ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const body = (await response.json()) as T & {
    ok?: boolean;
    error?: { message?: string };
  };
  if (!response.ok || body.ok === false) {
    throw new PropertyApiError(
      body.error?.message ?? `Yêu cầu thất bại (${response.status}).`,
      response.status,
    );
  }
  return body;
}

export type TransactionType = "SALE" | "RENT";

export type AvailabilityStatus =
  | "NEWLY_COLLECTED"
  | "FOR_SALE"
  | "FOR_RENT"
  | "ON_HOLD"
  | "TRANSACTED"
  | "UNAVAILABLE";

export type VerificationStatus =
  "UNVERIFIED" | "IN_PROGRESS" | "VERIFIED" | "NEEDS_REVERIFICATION";

export const VERIFICATION_GROUPS = [
  "ADDRESS_LOCATION",
  "PRICE",
  "AREA_FEATURES",
  "LEGAL_STATUS",
  "IMAGES_CONDITION",
  "OWNER_SOURCE",
] as const;

export type VerificationGroup = (typeof VERIFICATION_GROUPS)[number];

export const VERIFICATION_GROUP_LABELS: Record<VerificationGroup, string> = {
  ADDRESS_LOCATION: "Địa chỉ / vị trí",
  PRICE: "Giá bán / thuê",
  AREA_FEATURES: "Diện tích / đặc điểm",
  LEGAL_STATUS: "Pháp lý",
  IMAGES_CONDITION: "Ảnh / hiện trạng",
  OWNER_SOURCE: "Chủ sở hữu / nguồn",
};

export interface PropertyVerificationItem {
  id: string;
  propertyId: string;
  verificationGroup: VerificationGroup;
  status: VerificationStatus;
  note: string;
  verifiedAt: string | null;
}

export interface PropertyVerificationSummary {
  totalGroups: number;
  verifiedCount: number;
  inProgressCount: number;
  needsReverificationCount: number;
  unverifiedCount: number;
  pendingGroups: VerificationGroup[];
}

export interface PropertyVerificationDetail {
  propertyId: string;
  verificationStatus: VerificationStatus;
  summary: PropertyVerificationSummary;
  groups: PropertyVerificationItem[];
}

export interface PropertyHistoryItem {
  id: string;
  propertyId: string;
  fieldName: string;
  oldValue: string | null;
  newValue: string | null;
  changeReason: string | null;
  changedAt: string;
}

export interface PropertyHistoryListResponse {
  items: PropertyHistoryItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  SALE: "Bán",
  RENT: "Cho thuê",
};

export const AVAILABILITY_STATUS_LABELS: Record<AvailabilityStatus, string> = {
  NEWLY_COLLECTED: "Mới thu thập",
  FOR_SALE: "Đang bán",
  FOR_RENT: "Đang cho thuê",
  ON_HOLD: "Tạm ngưng",
  TRANSACTED: "Đã giao dịch",
  UNAVAILABLE: "Không khả dụng",
};

export const VERIFICATION_STATUS_LABELS: Record<VerificationStatus, string> = {
  UNVERIFIED: "Chưa xác minh",
  IN_PROGRESS: "Đang xác minh",
  VERIFIED: "Đã xác minh",
  NEEDS_REVERIFICATION: "Cần xác minh lại",
};

export interface CustomFieldDefinition {
  fieldKey: string;
  fieldLabel: string;
  valueType: "TEXT" | "NUMBER" | "BOOLEAN" | "DATE" | "SELECT";
  options?: string[];
}

export interface PropertyTypeConfig {
  code: string;
  categoryGroup: string;
  displayName: string;
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
  customFields: CustomFieldDefinition[];
}

export interface PropertyLocation {
  province?: string | null;
  district?: string | null;
  ward?: string | null;
  street?: string | null;
  fullAddress?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface PropertyCustomField {
  fieldKey: string;
  fieldLabel: string;
  fieldValue: string | null;
  valueType: string;
}

export interface PropertyProfile {
  id: string;
  code: string;
  title: string;
  transactionType: TransactionType;
  propertyTypeCode: string;
  priceVnd: number | null;
  areaSqm: number | null;
  unitPricePerSqm: number | null;
  availabilityStatus: AvailabilityStatus;
  verificationStatus: VerificationStatus;
  sourceId: string | null;
  notes: string;
  location: PropertyLocation | null;
  customFields: PropertyCustomField[];
  createdAt: string;
  updatedAt: string;
}

export interface PropertyListResponse {
  items: PropertyProfile[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface PropertyMediaItem {
  id: string;
  propertyId: string;
  mediaType: "IMAGE" | "DOCUMENT";
  category: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  checksumSha256: string;
  isPrimary: boolean;
  sortOrder: number;
  uploadedAt: string;
  url: string;
}

export interface CreatePropertyPayload {
  title: string;
  transactionType: TransactionType;
  propertyTypeCode: string;
  priceVnd?: number | null;
  areaSqm?: number | null;
  availabilityStatus?: AvailabilityStatus;
  verificationStatus?: VerificationStatus;
  sourceId?: string | null;
  notes?: string;
  location?: PropertyLocation | null;
  customFields?: Array<{ fieldKey: string; fieldValue: string | null }>;
}

export type UpdatePropertyPayload = Partial<CreatePropertyPayload>;

export function formatVnd(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) {
    return "Thỏa thuận";
  }
  return `${new Intl.NumberFormat("vi-VN").format(amount)} ₫`;
}

export async function listPropertyTypes(): Promise<PropertyTypeConfig[]> {
  const res = await apiFetch<{ ok: boolean; data: PropertyTypeConfig[] }>(
    "/api/v1/property-types",
  );
  return res.data;
}

export type PropertySortBy =
  "updatedAt" | "createdAt" | "priceVnd" | "areaSqm" | "title";

export type SortOrder = "asc" | "desc";

export interface PropertySearchFilters {
  keyword?: string;
  ftsQuery?: string;
  transactionType?: TransactionType;
  propertyTypeCode?: string;
  province?: string;
  district?: string;
  ward?: string;
  minPrice?: number;
  maxPrice?: number;
  minArea?: number;
  maxArea?: number;
  availabilityStatus?: AvailabilityStatus;
  verificationStatus?: VerificationStatus;
  sourceId?: string;
  sortBy?: PropertySortBy;
  sortOrder?: SortOrder;
  page?: number;
  pageSize?: number;
}

export async function listProperties(
  filters: PropertySearchFilters = {},
): Promise<PropertyListResponse> {
  const params = new URLSearchParams();
  if (filters.keyword) params.set("keyword", filters.keyword);
  if (filters.ftsQuery) params.set("ftsQuery", filters.ftsQuery);
  if (filters.transactionType)
    params.set("transactionType", filters.transactionType);
  if (filters.propertyTypeCode)
    params.set("propertyTypeCode", filters.propertyTypeCode);
  if (filters.province) params.set("province", filters.province);
  if (filters.district) params.set("district", filters.district);
  if (filters.ward) params.set("ward", filters.ward);
  if (filters.minPrice !== undefined)
    params.set("minPrice", String(filters.minPrice));
  if (filters.maxPrice !== undefined)
    params.set("maxPrice", String(filters.maxPrice));
  if (filters.minArea !== undefined)
    params.set("minArea", String(filters.minArea));
  if (filters.maxArea !== undefined)
    params.set("maxArea", String(filters.maxArea));
  if (filters.availabilityStatus)
    params.set("availabilityStatus", filters.availabilityStatus);
  if (filters.verificationStatus)
    params.set("verificationStatus", filters.verificationStatus);
  if (filters.sourceId) params.set("sourceId", filters.sourceId);
  if (filters.sortBy) params.set("sortBy", filters.sortBy);
  if (filters.sortOrder) params.set("sortOrder", filters.sortOrder);
  params.set("page", String(filters.page ?? 1));
  params.set("pageSize", String(filters.pageSize ?? 20));

  const res = await apiFetch<{ ok: boolean; data: PropertyListResponse }>(
    `/api/v1/properties?${params.toString()}`,
  );
  return res.data;
}

export async function getPropertyById(id: string): Promise<PropertyProfile> {
  const res = await apiFetch<{ ok: boolean; data: PropertyProfile }>(
    `/api/v1/properties/${id}`,
  );
  return res.data;
}

export async function createProperty(
  payload: CreatePropertyPayload,
): Promise<PropertyProfile> {
  const res = await apiFetch<{ ok: boolean; data: PropertyProfile }>(
    "/api/v1/properties",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function updateProperty(
  id: string,
  payload: UpdatePropertyPayload,
): Promise<PropertyProfile> {
  const res = await apiFetch<{ ok: boolean; data: PropertyProfile }>(
    `/api/v1/properties/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function deleteProperty(id: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/api/v1/properties/${id}`, {
    method: "DELETE",
  });
}

export async function listPropertyMedia(
  propertyId: string,
): Promise<PropertyMediaItem[]> {
  const res = await apiFetch<{ ok: boolean; data: PropertyMediaItem[] }>(
    `/api/v1/properties/${propertyId}/media`,
  );
  return res.data;
}

export async function uploadPropertyMedia(
  propertyId: string,
  file: File,
  category = "GENERAL",
  isPrimary = false,
): Promise<PropertyMediaItem> {
  const formData = new FormData();
  formData.append("category", category);
  formData.append("isPrimary", String(isPrimary));
  formData.append("file", file);

  const response = await fetch(`/api/v1/properties/${propertyId}/media`, {
    method: "POST",
    credentials: "include",
    body: formData,
  });

  const body = (await response.json()) as {
    ok: boolean;
    data?: PropertyMediaItem;
    error?: { message?: string };
  };

  if (!response.ok || !body.ok || !body.data) {
    throw new Error(body.error?.message ?? "Tải tệp lên thất bại.");
  }

  return body.data;
}

export async function deletePropertyMedia(
  propertyId: string,
  mediaId: string,
): Promise<void> {
  await apiFetch<{ ok: boolean }>(
    `/api/v1/properties/${propertyId}/media/${mediaId}`,
    { method: "DELETE" },
  );
}

export async function getPropertyVerification(
  propertyId: string,
): Promise<PropertyVerificationDetail> {
  const res = await apiFetch<{ ok: boolean; data: PropertyVerificationDetail }>(
    `/api/v1/properties/${propertyId}/verification`,
  );
  return res.data;
}

export async function updatePropertyVerificationGroup(
  propertyId: string,
  group: VerificationGroup,
  payload: {
    status?: VerificationStatus;
    note?: string;
    reverify?: boolean;
    changeReason?: string;
  },
): Promise<PropertyVerificationDetail> {
  const res = await apiFetch<{ ok: boolean; data: PropertyVerificationDetail }>(
    `/api/v1/properties/${propertyId}/verification/${group}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function updateOverallPropertyVerification(
  propertyId: string,
  payload: { verificationStatus: VerificationStatus; changeReason?: string },
): Promise<PropertyVerificationDetail> {
  const res = await apiFetch<{ ok: boolean; data: PropertyVerificationDetail }>(
    `/api/v1/properties/${propertyId}/verification`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

export async function listPropertyHistory(
  propertyId: string,
  page = 1,
  pageSize = 20,
): Promise<PropertyHistoryListResponse> {
  const res = await apiFetch<{
    ok: boolean;
    data: PropertyHistoryListResponse;
  }>(
    `/api/v1/properties/${propertyId}/history?page=${page}&pageSize=${pageSize}`,
  );
  return res.data;
}

export type NaturalLanguageParseStatus =
  "STRUCTURED" | "PARTIAL" | "FALLBACK" | "AMBIGUOUS";

export interface RecognizedTerm {
  sourceText: string;
  filterKey: keyof PropertySearchFilters;
  parsedValue: string | number;
  displayLabel: string;
}

export interface NaturalLanguageParseResult {
  originalQuery: string;
  normalizedQuery: string;
  status: NaturalLanguageParseStatus;
  filters: Partial<PropertySearchFilters>;
  recognizedTerms: RecognizedTerm[];
  unrecognizedTerms: string[];
  warnings: string[];
  ftsQuery?: string;
}

export async function parseNaturalLanguageSearch(
  query: string,
): Promise<NaturalLanguageParseResult> {
  const res = await apiFetch<{
    ok: boolean;
    data: NaturalLanguageParseResult;
  }>("/api/v1/properties/search/parse", {
    method: "POST",
    body: JSON.stringify({ query }),
  });
  return res.data;
}
