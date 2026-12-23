export const CUSTOMER_SOURCE_TAGS = [
  "MANUAL",
  "FACEBOOK",
  "ZALO",
  "REFERRAL",
  "WALK_IN",
  "WEBSITE",
  "OTHER",
] as const;

export type CustomerSourceTag = (typeof CUSTOMER_SOURCE_TAGS)[number];

export const CUSTOMER_PIPELINE_STAGES = [
  "NEW_LEAD",
  "CONTACTED",
  "QUALIFIED",
  "VIEWING_SCHEDULED",
  "NEGOTIATING",
  "WON",
  "LOST",
] as const;

export type CustomerPipelineStage = (typeof CUSTOMER_PIPELINE_STAGES)[number];

export const CUSTOMER_PROPERTY_STATUSES = [
  "INTERESTED",
  "VIEWED",
  "REJECTED",
  "OFFERED",
] as const;

export type CustomerPropertyStatus =
  (typeof CUSTOMER_PROPERTY_STATUSES)[number];

export const PIPELINE_STAGE_LABELS: Record<CustomerPipelineStage, string> = {
  NEW_LEAD: "Khách mới",
  CONTACTED: "Đã liên hệ",
  QUALIFIED: "Đủ điều kiện",
  VIEWING_SCHEDULED: "Hẹn xem nhà",
  NEGOTIATING: "Đang thương lượng",
  WON: "Chốt thành công",
  LOST: "Ngưng / Mất khách",
};

export const SOURCE_TAG_LABELS: Record<CustomerSourceTag, string> = {
  MANUAL: "Nhập thủ công",
  FACEBOOK: "Facebook",
  ZALO: "Zalo",
  REFERRAL: "Giới thiệu",
  WALK_IN: "Khách vãng lai",
  WEBSITE: "Website",
  OTHER: "Khác",
};

export const LINK_STATUS_LABELS: Record<CustomerPropertyStatus, string> = {
  INTERESTED: "Quan tâm",
  VIEWED: "Đã xem",
  REJECTED: "Từ chối",
  OFFERED: "Đã trả giá",
};

export interface CustomerRecord {
  id: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  sourceTag: CustomerSourceTag;
  pipelineStage: CustomerPipelineStage;
  budgetMinVnd: number | null;
  budgetMaxVnd: number | null;
  preferredPropertyType: string | null;
  preferredAreaMinSqm: number | null;
  preferredAreaMaxSqm: number | null;
  preferredLocation: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerPropertyLinkItem {
  id: string;
  customerId: string;
  propertyId: string;
  propertyCode: string | null;
  propertyTitle: string | null;
  propertyDeleted: boolean;
  status: CustomerPropertyStatus;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerDetail extends CustomerRecord {
  linkedProperties: CustomerPropertyLinkItem[];
}

export interface CustomerListResponse {
  items: CustomerRecord[];
  total: number;
  page: number;
  pageSize: number;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const hasBody = init?.body !== undefined && !(init.body instanceof FormData);
  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers: {
      ...(hasBody ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as {
      error?: { code?: string; message?: string };
    };
    const err = new Error(
      body.error?.message ?? `Yêu cầu thất bại (${res.status})`,
    ) as Error & { code?: string; status?: number };
    err.code = body.error?.code;
    err.status = res.status;
    throw err;
  }
  return (await res.json()) as T;
}

export function listCustomers(params: {
  page?: number;
  pageSize?: number;
  q?: string;
  pipelineStage?: string;
  sourceTag?: string;
  sortBy?: string;
  sortDir?: string;
}): Promise<CustomerListResponse> {
  const qs = new URLSearchParams();
  if (params.page) qs.set("page", String(params.page));
  if (params.pageSize) qs.set("pageSize", String(params.pageSize));
  if (params.q) qs.set("q", params.q);
  if (params.pipelineStage) qs.set("pipelineStage", params.pipelineStage);
  if (params.sourceTag) qs.set("sourceTag", params.sourceTag);
  if (params.sortBy) qs.set("sortBy", params.sortBy);
  if (params.sortDir) qs.set("sortDir", params.sortDir);
  return requestJson<CustomerListResponse>(
    `/api/v1/customers?${qs.toString()}`,
  );
}

export function getCustomerDetail(id: string): Promise<CustomerDetail> {
  return requestJson<CustomerDetail>(`/api/v1/customers/${id}`);
}

export function createCustomer(
  payload: Record<string, unknown>,
): Promise<CustomerRecord> {
  return requestJson<CustomerRecord>("/api/v1/customers", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateCustomer(
  id: string,
  payload: Record<string, unknown>,
): Promise<CustomerDetail> {
  return requestJson<CustomerDetail>(`/api/v1/customers/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteCustomer(id: string): Promise<{ deleted: boolean }> {
  return requestJson<{ deleted: boolean }>(`/api/v1/customers/${id}`, {
    method: "DELETE",
  });
}

export function linkCustomerProperty(
  customerId: string,
  propertyId: string,
  payload: { status: CustomerPropertyStatus; notes?: string | null },
): Promise<CustomerPropertyLinkItem> {
  return requestJson<CustomerPropertyLinkItem>(
    `/api/v1/customers/${customerId}/properties/${propertyId}`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export function updateCustomerPropertyLink(
  customerId: string,
  propertyId: string,
  payload: { status?: CustomerPropertyStatus; notes?: string | null },
): Promise<CustomerPropertyLinkItem> {
  return requestJson<CustomerPropertyLinkItem>(
    `/api/v1/customers/${customerId}/properties/${propertyId}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}

export function unlinkCustomerProperty(
  customerId: string,
  propertyId: string,
): Promise<{ deleted: boolean }> {
  return requestJson<{ deleted: boolean }>(
    `/api/v1/customers/${customerId}/properties/${propertyId}`,
    { method: "DELETE" },
  );
}
