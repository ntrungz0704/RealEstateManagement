export type CommissionCalcMode = "PERCENT" | "FIXED";
export type PaymentMethod = "CASH" | "BANK_TRANSFER" | "OTHER";
export type FinancialTxType = "INCOME" | "EXPENSE";
export type FinancialTxCategory =
  | "COMMISSION"
  | "MARKETING"
  | "VIEWING_COST"
  | "REFERRAL_SPLIT"
  | "OFFICE"
  | "OTHER_INCOME"
  | "OTHER_EXPENSE";

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  BANK_TRANSFER: "Chuyển khoản",
  CASH: "Tiền mặt",
  OTHER: "Khác",
};

export const TX_CATEGORY_LABELS: Record<FinancialTxCategory, string> = {
  COMMISSION: "Thu hoa hồng",
  MARKETING: "Quảng cáo / Đăng tin",
  VIEWING_COST: "Chi phí dẫn khách / Xăng xe",
  REFERRAL_SPLIT: "Chia hoa hồng / Giới thiệu",
  OFFICE: "Văn phòng / Công cụ",
  OTHER_INCOME: "Thu nhập khác",
  OTHER_EXPENSE: "Chi phí khác",
};

export interface CashflowSummary {
  totalIncomeVnd: number;
  commissionIncomeVnd: number;
  otherIncomeVnd: number;
  totalExpenseVnd: number;
  netCashflowVnd: number;
  totalExpectedNetCommissionVnd: number;
  totalSplitOutVnd: number;
  totalReceivedCommissionVnd: number;
  pendingCommissionVnd: number;
  transactionCount: number;
}

export interface CommissionReceipt {
  id: string;
  dealCommissionId: string;
  dealId: string;
  amountVnd: number;
  receivedAt: string;
  paymentMethod: PaymentMethod;
  payerName: string | null;
  referenceCode: string | null;
  status: "ACTIVE" | "VOIDED";
  voidedAt: string | null;
  voidReason: string | null;
  notes: string | null;
}

export interface DealCommissionItem {
  id: string;
  dealId: string;
  dealCode: string;
  dealStatus: string;
  agreedPriceVnd: number | null;
  askingPriceVnd: number | null;
  propertyId: string;
  propertyCode: string | null;
  propertyTitle: string | null;
  customerName: string | null;
  calcMode: CommissionCalcMode;
  rateBps: number | null;
  fixedAmountVnd: number | null;
  expectedGrossVnd: number;
  splitOutVnd: number;
  expectedNetVnd: number;
  receivedVnd: number;
  remainingVnd: number;
  notes: string | null;
  receipts: CommissionReceipt[];
}

export interface FinancialTransactionItem {
  id: string;
  type: FinancialTxType;
  category: FinancialTxCategory;
  amountVnd: number;
  occurredAt: string;
  dealId: string | null;
  dealCode: string | null;
  propertyId: string | null;
  propertyCode: string | null;
  propertyTitle: string | null;
  commissionReceiptId: string | null;
  status: "ACTIVE" | "REVERSED";
  paymentMethod: PaymentMethod;
  description: string;
  notes: string | null;
}

async function parseJson<T>(res: Response): Promise<T> {
  const payload = (await res.json()) as {
    ok?: boolean;
    data?: T;
    error?: { code?: string; message?: string };
  };
  if (!res.ok || payload.ok === false) {
    throw new Error(
      payload.error?.message ?? `Yêu cầu thất bại (HTTP ${res.status}).`,
    );
  }
  return payload.data as T;
}

export async function getFinanceSummaryApi(): Promise<CashflowSummary> {
  const res = await fetch("/api/v1/finance/summary", {
    credentials: "include",
  });
  return parseJson(res);
}

export async function listCommissionsApi(): Promise<DealCommissionItem[]> {
  const res = await fetch("/api/v1/finance/commissions", {
    credentials: "include",
  });
  return parseJson(res);
}

export async function upsertDealCommissionApi(
  dealId: string,
  input: {
    calcMode: CommissionCalcMode;
    rateBps?: number | null;
    fixedAmountVnd?: number | null;
    splitOutVnd?: number;
    notes?: string | null;
  },
): Promise<DealCommissionItem> {
  const res = await fetch(
    `/api/v1/finance/deals/${encodeURIComponent(dealId)}/commission`,
    {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );
  return parseJson(res);
}

export async function createCommissionReceiptApi(
  dealId: string,
  input: {
    amountVnd: number;
    receivedAt: string;
    paymentMethod: PaymentMethod;
    payerName?: string | null;
    referenceCode?: string | null;
    idempotencyKey?: string | null;
    notes?: string | null;
  },
): Promise<DealCommissionItem> {
  const res = await fetch(
    `/api/v1/finance/deals/${encodeURIComponent(dealId)}/receipts`,
    {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );
  return parseJson(res);
}

export async function voidCommissionReceiptApi(
  id: string,
  reason: string,
): Promise<void> {
  const res = await fetch(
    `/api/v1/finance/receipts/${encodeURIComponent(id)}/void`,
    {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    },
  );
  await parseJson(res);
}

export async function listTransactionsApi(params?: {
  type?: FinancialTxType | "";
}): Promise<FinancialTransactionItem[]> {
  const qs = new URLSearchParams();
  if (params?.type) qs.set("type", params.type);
  const query = qs.toString();
  const res = await fetch(
    `/api/v1/finance/transactions${query ? `?${query}` : ""}`,
    { credentials: "include" },
  );
  return parseJson(res);
}

export async function createTransactionApi(input: {
  type: FinancialTxType;
  category: FinancialTxCategory;
  amountVnd: number;
  occurredAt: string;
  dealId?: string | null;
  paymentMethod: PaymentMethod;
  description: string;
  notes?: string | null;
}): Promise<FinancialTransactionItem> {
  const res = await fetch("/api/v1/finance/transactions", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return parseJson(res);
}

export async function deleteTransactionApi(id: string): Promise<void> {
  const res = await fetch(
    `/api/v1/finance/transactions/${encodeURIComponent(id)}`,
    { method: "DELETE", credentials: "include" },
  );
  await parseJson(res);
}
