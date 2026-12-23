export type ViewingOutcome =
  "INTERESTED" | "CONSIDERING" | "OFFERED" | "NOT_SUITABLE";

export interface PropertyViewingRecord {
  id: string;
  propertyId: string;
  propertyCode?: string | null;
  propertyTitle?: string | null;
  customerId: string;
  customerName?: string | null;
  customerPhone?: string | null;
  appointmentId: string | null;
  dealId: string | null;
  viewedAt: string;
  guideName: string | null;
  outcome: ViewingOutcome;
  interestLevel: number | null;
  offeredPriceVnd: number | null;
  customerFeedback: string | null;
  rejectionReason: string | null;
  nextActionNote: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export const VIEWING_OUTCOME_LABELS: Record<ViewingOutcome, string> = {
  INTERESTED: "Quan tâm",
  CONSIDERING: "Đang cân nhắc",
  OFFERED: "Khách trả giá",
  NOT_SUITABLE: "Không phù hợp",
};

async function parseJson<T>(res: Response): Promise<T> {
  const payload = (await res.json()) as {
    ok?: boolean;
    data?: T;
    error?: { code?: string; message?: string };
  };
  if (!res.ok) {
    throw new Error(
      payload.error?.message ?? `Yêu cầu thất bại (HTTP ${res.status}).`,
    );
  }
  return payload.data as T;
}

export async function listViewingsApi(params?: {
  outcome?: ViewingOutcome | "";
  page?: number;
  pageSize?: number;
}): Promise<{
  items: PropertyViewingRecord[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const qs = new URLSearchParams();
  if (params?.outcome) qs.set("outcome", params.outcome);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.pageSize) qs.set("pageSize", String(params.pageSize));
  const queryStr = qs.toString();
  const res = await fetch(`/api/v1/viewings${queryStr ? `?${queryStr}` : ""}`, {
    credentials: "include",
  });
  return parseJson(res);
}

export async function createViewingApi(input: {
  propertyId: string;
  propertyCode?: string | null;
  propertyTitle?: string | null;
  customerId: string;
  customerName?: string | null;
  customerPhone?: string | null;
  appointmentId?: string | null;
  dealId?: string | null;
  viewedAt: string;
  outcome: ViewingOutcome;
  interestLevel?: number | null;
  offeredPriceVnd?: number | null;
  notes?: string | null;
}): Promise<PropertyViewingRecord> {
  const res = await fetch("/api/v1/viewings", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return parseJson(res);
}

export async function updateViewingApi(
  id: string,
  input: {
    outcome?: ViewingOutcome;
    interestLevel?: number | null;
    notes?: string | null;
  },
): Promise<PropertyViewingRecord> {
  const res = await fetch(`/api/v1/viewings/${encodeURIComponent(id)}`, {
    method: "PATCH",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const body = (await res.json()) as {
    ok?: boolean;
    data?: PropertyViewingRecord;
    error?: { message?: string };
  };
  if (!res.ok || !body.ok || !body.data) {
    throw new Error(body.error?.message ?? "Không thể cập nhật lượt xem.");
  }
  return body.data;
}

export async function softDeleteViewingApi(id: string): Promise<void> {
  const res = await fetch(`/api/v1/viewings/${encodeURIComponent(id)}`, {
    method: "DELETE",
    credentials: "include",
  });
  await parseJson(res);
}
