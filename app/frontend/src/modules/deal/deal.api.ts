export type DealStatus =
  "NEGOTIATING" | "DEPOSIT" | "CONTRACTED" | "COMPLETED" | "LOST" | "CANCELLED";

export type DealFailureReason =
  | "PRICE_MISMATCH"
  | "CUSTOMER_WITHDREW"
  | "OWNER_WITHDREW"
  | "LEGAL_ISSUE"
  | "FINANCING_FAILED"
  | "OTHER";

export interface DealRecord {
  id: string;
  code: string;
  propertyId: string;
  primaryCustomerId: string;
  coBuyerNotes: string | null;
  transactionType: "SALE" | "RENT";
  status: DealStatus;
  askingPriceVnd: number | null;
  agreedPriceVnd: number | null;
  depositAmountVnd: number | null;
  depositDate: string | null;
  contractDate: string | null;
  openedAt: string;
  completedAt: string | null;
  closedAt: string | null;
  failureReason: DealFailureReason | null;
  failureNote: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DealWarning {
  code:
    | "PROPERTY_HAS_ACTIVE_DEALS"
    | "CUSTOMER_HAS_ACTIVE_DEALS"
    | "PAIR_HAS_ACTIVE_DEALS";
  message: string;
  count: number;
}

export interface DealHistoryItem {
  id: string;
  dealId: string;
  fieldName: string;
  oldValue: string | null;
  newValue: string | null;
  changeReason: string | null;
  changedAt: string;
}

export const DEAL_STATUS_LABELS: Record<DealStatus, string> = {
  NEGOTIATING: "Đang thương lượng",
  DEPOSIT: "Đã đặt cọc",
  CONTRACTED: "Đã ký hợp đồng",
  COMPLETED: "Hoàn tất",
  LOST: "Thất bại (Mất khách)",
  CANCELLED: "Đã hủy",
};

export const DEAL_FAILURE_REASON_LABELS: Record<DealFailureReason, string> = {
  PRICE_MISMATCH: "Không thống nhất được giá",
  CUSTOMER_WITHDREW: "Khách đổi ý / dừng nhu cầu",
  OWNER_WITHDREW: "Chủ nhà đổi ý / bán cho người khác",
  LEGAL_ISSUE: "Vướng pháp lý / quy hoạch",
  FINANCING_FAILED: "Không thu xếp được tài chính",
  OTHER: "Lý do khác",
};

export const ALLOWED_DEAL_TRANSITIONS: Record<DealStatus, DealStatus[]> = {
  NEGOTIATING: ["DEPOSIT", "CONTRACTED", "LOST", "CANCELLED"],
  DEPOSIT: ["CONTRACTED", "COMPLETED", "CANCELLED", "NEGOTIATING"],
  CONTRACTED: ["COMPLETED", "CANCELLED"],
  LOST: ["NEGOTIATING"],
  CANCELLED: ["NEGOTIATING"],
  COMPLETED: [],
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

export async function listDealsApi(params?: {
  status?: DealStatus | "";
  page?: number;
  pageSize?: number;
}): Promise<{
  items: DealRecord[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const qs = new URLSearchParams();
  if (params?.status) qs.set("status", params.status);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.pageSize) qs.set("pageSize", String(params.pageSize));
  const queryStr = qs.toString();
  const res = await fetch(`/api/v1/deals${queryStr ? `?${queryStr}` : ""}`, {
    credentials: "include",
  });
  return parseJson(res);
}

export async function createDealApi(input: {
  propertyId: string;
  primaryCustomerId: string;
  transactionType: "SALE" | "RENT";
  coBuyerNotes?: string | null;
  askingPriceVnd?: number | null;
  agreedPriceVnd?: number | null;
  notes?: string | null;
}): Promise<{ deal: DealRecord; warnings: DealWarning[] }> {
  const res = await fetch("/api/v1/deals", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return parseJson(res);
}

export async function getDealDetailApi(id: string): Promise<{
  deal: DealRecord;
  history: DealHistoryItem[];
  viewings: Array<{
    id: string;
    viewedAt: string;
    outcome: string;
    notes: string | null;
  }>;
}> {
  const res = await fetch(`/api/v1/deals/${encodeURIComponent(id)}`, {
    credentials: "include",
  });
  return parseJson(res);
}

export async function transitionDealStatusApi(
  id: string,
  input: {
    status: DealStatus;
    failureReason?: DealFailureReason | null;
    failureNote?: string | null;
    changeReason?: string | null;
    depositAmountVnd?: number | null;
    depositDate?: string | null;
    agreedPriceVnd?: number | null;
  },
): Promise<DealRecord> {
  const res = await fetch(`/api/v1/deals/${encodeURIComponent(id)}/status`, {
    method: "PATCH",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return parseJson(res);
}

export async function softDeleteDealApi(id: string): Promise<void> {
  const res = await fetch(`/api/v1/deals/${encodeURIComponent(id)}`, {
    method: "DELETE",
    credentials: "include",
  });
  await parseJson(res);
}
