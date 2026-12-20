import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownLeft,
  ArrowUpRight,
  BadgeDollarSign,
  Plus,
  Receipt,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { PageContainer } from "../../components/layout/PageContainer";
import { listDealsApi } from "../deal/deal.api";
import {
  PAYMENT_METHOD_LABELS,
  TX_CATEGORY_LABELS,
  createCommissionReceiptApi,
  createTransactionApi,
  deleteTransactionApi,
  getFinanceSummaryApi,
  listCommissionsApi,
  listTransactionsApi,
  upsertDealCommissionApi,
  voidCommissionReceiptApi,
  type CommissionCalcMode,
  type FinancialTxCategory,
  type FinancialTxType,
  type PaymentMethod,
} from "./finance.api";

function formatMoney(vnd: number): string {
  return `${vnd.toLocaleString("vi-VN")} ₫`;
}

export function FinancePage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"commissions" | "ledger">(
    "commissions",
  );
  const [txTypeFilter, setTxTypeFilter] = useState<FinancialTxType | "">("");

  // Modal states
  const [showCommissionModal, setShowCommissionModal] = useState(false);
  const [commDealId, setCommDealId] = useState("");
  const [commMode, setCommMode] = useState<CommissionCalcMode>("PERCENT");
  const [commRateBps, setCommRateBps] = useState("150");
  const [commFixed, setCommFixed] = useState("");
  const [commSplitOut, setCommSplitOut] = useState("0");
  const [commNotes, setCommNotes] = useState("");
  const [commError, setCommError] = useState<string | null>(null);
  const [savingComm, setSavingComm] = useState(false);

  const [receiptDealId, setReceiptDealId] = useState<string | null>(null);
  const [receiptAmount, setReceiptAmount] = useState("");
  const [receiptDate, setReceiptDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [receiptMethod, setReceiptMethod] =
    useState<PaymentMethod>("BANK_TRANSFER");
  const [receiptPayer, setReceiptPayer] = useState("");
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [savingReceipt, setSavingReceipt] = useState(false);

  const [showTxModal, setShowTxModal] = useState(false);
  const [txType, setTxType] = useState<FinancialTxType>("EXPENSE");
  const [txCategory, setTxCategory] =
    useState<FinancialTxCategory>("MARKETING");
  const [txAmount, setTxAmount] = useState("");
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));
  const [txMethod, setTxMethod] = useState<PaymentMethod>("BANK_TRANSFER");
  const [txDesc, setTxDesc] = useState("");
  const [txError, setTxError] = useState<string | null>(null);
  const [savingTx, setSavingTx] = useState(false);

  const summaryQuery = useQuery({
    queryKey: ["finance-summary"],
    queryFn: getFinanceSummaryApi,
  });

  const commissionsQuery = useQuery({
    queryKey: ["finance-commissions"],
    queryFn: listCommissionsApi,
  });

  const transactionsQuery = useQuery({
    queryKey: ["finance-transactions", txTypeFilter],
    queryFn: () => listTransactionsApi({ type: txTypeFilter }),
  });

  const dealsQuery = useQuery({
    queryKey: ["finance-deals-picker"],
    queryFn: () => listDealsApi({ page: 1, pageSize: 100 }),
  });

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["finance-summary"] }),
      queryClient.invalidateQueries({ queryKey: ["finance-commissions"] }),
      queryClient.invalidateQueries({ queryKey: ["finance-transactions"] }),
    ]);
  };

  const handleSaveCommission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commDealId) {
      setCommError("Vui lòng chọn giao dịch.");
      return;
    }
    setSavingComm(true);
    setCommError(null);
    try {
      await upsertDealCommissionApi(commDealId, {
        calcMode: commMode,
        rateBps: commMode === "PERCENT" ? Number(commRateBps) : null,
        fixedAmountVnd: commMode === "FIXED" ? Number(commFixed) : null,
        splitOutVnd: Number(commSplitOut) || 0,
        notes: commNotes.trim() || null,
      });
      await refreshAll();
      setShowCommissionModal(false);
    } catch (err) {
      setCommError(
        err instanceof Error ? err.message : "Không thể lưu thiết lập hoa hồng.",
      );
    } finally {
      setSavingComm(false);
    }
  };

  const handleSaveReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiptDealId) return;
    setSavingReceipt(true);
    setReceiptError(null);
    try {
      await createCommissionReceiptApi(receiptDealId, {
        amountVnd: Number(receiptAmount),
        receivedAt: receiptDate,
        paymentMethod: receiptMethod,
        payerName: receiptPayer.trim() || null,
        idempotencyKey: `rec-${receiptDealId}-${Date.now()}`,
      });
      await refreshAll();
      setReceiptDealId(null);
      setReceiptAmount("");
      setReceiptPayer("");
    } catch (err) {
      setReceiptError(
        err instanceof Error ? err.message : "Không thể ghi nhận đợt thu.",
      );
    } finally {
      setSavingReceipt(false);
    }
  };

  const handleSaveTx = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTx(true);
    setTxError(null);
    try {
      await createTransactionApi({
        type: txType,
        category: txCategory,
        amountVnd: Number(txAmount),
        occurredAt: txDate,
        paymentMethod: txMethod,
        description: txDesc.trim(),
      });
      await refreshAll();
      setShowTxModal(false);
      setTxAmount("");
      setTxDesc("");
    } catch (err) {
      setTxError(
        err instanceof Error ? err.message : "Không thể lưu khoản thu/chi.",
      );
    } finally {
      setSavingTx(false);
    }
  };

  const summary = summaryQuery.data;
  const commissions = commissionsQuery.data ?? [];
  const transactions = transactionsQuery.data ?? [];
  const deals = dealsQuery.data?.items ?? [];

  return (
    <PageContainer>
      <div className="space-y-5">
        <div
          role="status"
          className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          <strong className="font-semibold">
            NOT ACCEPTED — PENDING WP-11C OWNER ACCEPTANCE:
          </strong>{" "}
          Module Tài chính & Hoa hồng đang ở trạng thái kiểm thử có kiểm soát,
          chưa được Project Owner nghiệm thu chính thức cho vận hành sản xuất.
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Tài chính & Hoa hồng
            </h1>
            <p className="text-xs text-slate-500">
              Theo dõi hoa hồng dự kiến, đợt thu thực tế và dòng tiền ròng môi
              giới (không tính tiền đặt cọc hộ vào dòng tiền).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCommError(null);
                setShowCommissionModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
            >
              <BadgeDollarSign className="h-4 w-4" />
              Thiết lập hoa hồng Deal
            </button>
            <button
              type="button"
              onClick={() => {
                setTxError(null);
                setShowTxModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Ghi nhận Thu / Chi
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Hoa hồng ròng dự kiến</span>
              <BadgeDollarSign className="h-4 w-4 text-blue-600" />
            </div>
            <div className="mt-2 text-lg font-bold tabular-nums text-slate-900">
              {formatMoney(summary?.totalExpectedNetCommissionVnd ?? 0)}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Đã trừ chia ngoài: {formatMoney(summary?.totalSplitOutVnd ?? 0)}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Hoa hồng đã thu</span>
              <ArrowDownLeft className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-2 text-lg font-bold tabular-nums text-emerald-700">
              {formatMoney(summary?.totalReceivedCommissionVnd ?? 0)}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Chờ thu: {formatMoney(summary?.pendingCommissionVnd ?? 0)}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Tổng chi phí môi giới</span>
              <ArrowUpRight className="h-4 w-4 text-rose-600" />
            </div>
            <div className="mt-2 text-lg font-bold tabular-nums text-rose-700">
              {formatMoney(summary?.totalExpenseVnd ?? 0)}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Quảng cáo, dẫn khách, vận hành...
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Dòng tiền ròng (Thu - Chi)</span>
              <Wallet className="h-4 w-4 text-indigo-600" />
            </div>
            <div
              className={`mt-2 text-lg font-bold tabular-nums ${
                (summary?.netCashflowVnd ?? 0) >= 0
                  ? "text-indigo-700"
                  : "text-rose-700"
              }`}
            >
              {formatMoney(summary?.netCashflowVnd ?? 0)}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              {summary?.transactionCount ?? 0} bút toán trong sổ thu chi
            </p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 border-b border-slate-200">
          <button
            type="button"
            onClick={() => setActiveTab("commissions")}
            className={`border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
              activeTab === "commissions"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            Hoa hồng theo Giao dịch ({commissions.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("ledger")}
            className={`border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
              activeTab === "ledger"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            Sổ thu chi môi giới ({transactions.length})
          </button>
        </div>

        {activeTab === "commissions" ? (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-50 text-left font-semibold text-slate-600">
                <tr>
                  <th className="px-3.5 py-2.5">Giao dịch / BĐS</th>
                  <th className="px-3.5 py-2.5">Cách tính</th>
                  <th className="px-3.5 py-2.5 text-right">Tổng HH</th>
                  <th className="px-3.5 py-2.5 text-right">Chia ngoài</th>
                  <th className="px-3.5 py-2.5 text-right">HH ròng</th>
                  <th className="px-3.5 py-2.5 text-right">Đã thu</th>
                  <th className="px-3.5 py-2.5 text-right">Còn lại</th>
                  <th className="px-3.5 py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {commissions.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      Chưa có giao dịch nào được thiết lập hoa hồng. Bấm{" "}
                      <strong>Thiết lập hoa hồng Deal</strong> để bắt đầu.
                    </td>
                  </tr>
                ) : (
                  commissions.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-3.5 py-2.5">
                        <div className="font-semibold text-slate-900">
                          {item.dealCode} · {item.propertyTitle ?? item.propertyCode}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Khách: {item.customerName ?? "—"}
                        </div>
                        {item.receipts.length > 0 && (
                          <div className="mt-1.5 space-y-1">
                            {item.receipts.map((r) => (
                              <div
                                key={r.id}
                                className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[10px] mr-1 ${
                                  r.status === "VOIDED"
                                    ? "bg-slate-100 text-slate-500 line-through"
                                    : "bg-emerald-50 text-emerald-800"
                                }`}
                                title={
                                  r.status === "VOIDED"
                                    ? `Đã hủy: ${r.voidReason ?? ""}`
                                    : undefined
                                }
                              >
                                <Receipt className="h-3 w-3" />
                                {r.receivedAt}: {formatMoney(r.amountVnd)}
                                {r.status === "VOIDED" ? (
                                  <span className="ml-1 font-semibold no-underline">
                                    (ĐÃ HỦY)
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const reason = window.prompt(
                                        "Nhập lý do hủy/đảo bút toán đợt thu này (tối thiểu 3 ký tự):",
                                      );
                                      if (reason && reason.trim().length >= 3) {
                                        void voidCommissionReceiptApi(
                                          r.id,
                                          reason.trim(),
                                        ).then(refreshAll);
                                      }
                                    }}
                                    className="ml-1 text-emerald-700 hover:text-red-600"
                                    title="Hủy / Đảo bút toán (giữ lịch sử đối soát)"
                                  >
                                    Hủy
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-slate-600">
                        {item.calcMode === "PERCENT"
                          ? `${item.rateBps ?? 0} bps (${((item.rateBps ?? 0) / 100).toFixed(2)}%)`
                          : "Cố định"}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-right tabular-nums text-slate-700">
                        {formatMoney(item.expectedGrossVnd)}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-right tabular-nums text-slate-500">
                        {formatMoney(item.splitOutVnd)}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                        {formatMoney(item.expectedNetVnd)}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-semibold tabular-nums text-emerald-700">
                        {formatMoney(item.receivedVnd)}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-semibold tabular-nums text-amber-700">
                        {formatMoney(item.remainingVnd)}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setReceiptDealId(item.dealId);
                            setReceiptAmount(
                              item.remainingVnd > 0
                                ? String(item.remainingVnd)
                                : "",
                            );
                            setReceiptError(null);
                          }}
                          className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                        >
                          + Thu tiền
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <select
                value={txTypeFilter}
                onChange={(e) =>
                  setTxTypeFilter(e.target.value as FinancialTxType | "")
                }
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              >
                <option value="">Tất cả Thu & Chi</option>
                <option value="INCOME">Chỉ khoản Thu</option>
                <option value="EXPENSE">Chỉ khoản Chi</option>
              </select>
            </div>
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-left font-semibold text-slate-600">
                  <tr>
                    <th className="px-3.5 py-2.5">Ngày</th>
                    <th className="px-3.5 py-2.5">Loại</th>
                    <th className="px-3.5 py-2.5">Danh mục</th>
                    <th className="px-3.5 py-2.5">Mô tả</th>
                    <th className="px-3.5 py-2.5">Thanh toán</th>
                    <th className="px-3.5 py-2.5 text-right">Số tiền</th>
                    <th className="px-3.5 py-2.5 text-right">Xóa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-8 text-center text-slate-500"
                      >
                        Chưa có bút toán thu chi nào.
                      </td>
                    </tr>
                  ) : (
                    transactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-slate-600">
                          {tx.occurredAt}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2.5">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              tx.type === "INCOME"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-rose-50 text-rose-700"
                            }`}
                          >
                            {tx.type === "INCOME" ? "Thu" : "Chi"}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2.5 text-slate-700">
                          {TX_CATEGORY_LABELS[tx.category]}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-900">
                          {tx.description}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2.5 text-slate-600">
                          {PAYMENT_METHOD_LABELS[tx.paymentMethod]}
                        </td>
                        <td
                          className={`whitespace-nowrap px-3.5 py-2.5 text-right font-semibold tabular-nums ${
                            tx.type === "INCOME"
                              ? "text-emerald-700"
                              : "text-rose-700"
                          }`}
                        >
                          {tx.type === "INCOME" ? "+" : "-"}
                          {formatMoney(tx.amountVnd)}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2.5 text-right">
                          {!tx.commissionReceiptId ? (
                            <button
                              type="button"
                              onClick={() =>
                                void deleteTransactionApi(tx.id).then(refreshAll)
                              }
                              className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              title="Xóa khoản thu/chi"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400">
                              Từ HH
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Modal: Thiết lập hoa hồng Deal */}
        {showCommissionModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
            <form
              onSubmit={(e) => void handleSaveCommission(e)}
              className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  Thiết lập hoa hồng cho Giao dịch
                </h2>
                <button
                  type="button"
                  onClick={() => setShowCommissionModal(false)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {commError && (
                <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                  {commError}
                </div>
              )}
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Chọn giao dịch (Deal)
                </label>
                <select
                  value={commDealId}
                  onChange={(e) => setCommDealId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  required
                >
                  <option value="">-- Chọn giao dịch --</option>
                  {deals.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} · Giá chốt:{" "}
                      {(d.agreedPriceVnd ?? d.askingPriceVnd ?? 0).toLocaleString(
                        "vi-VN",
                      )}{" "}
                      ₫
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Cách tính
                  </label>
                  <select
                    value={commMode}
                    onChange={(e) =>
                      setCommMode(e.target.value as CommissionCalcMode)
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="PERCENT">Theo % giá chốt</option>
                    <option value="FIXED">Số tiền cố định (VND)</option>
                  </select>
                </div>
                {commMode === "PERCENT" ? (
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700">
                      Tỷ lệ (bps, 0–10000; VD: 150 = 1.5%)
                    </label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      max="10000"
                      value={commRateBps}
                      onChange={(e) => setCommRateBps(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      required
                    />
                  </div>
                ) : (
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-700">
                      Hoa hồng cố định (VND)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={commFixed}
                      onChange={(e) => setCommFixed(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      required
                    />
                  </div>
                )}
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Chia hoa hồng ngoài / Đầu chủ (VND)
                </label>
                <input
                  type="number"
                  min="0"
                  value={commSplitOut}
                  onChange={(e) => setCommSplitOut(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Ghi chú
                </label>
                <input
                  type="text"
                  value={commNotes}
                  onChange={(e) => setCommNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  placeholder="VD: Chia 50/50 với đầu chủ..."
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCommissionModal(false)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingComm}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {savingComm ? "Đang lưu..." : "Lưu thiết lập"}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Modal: Ghi nhận đợt thu hoa hồng */}
        {receiptDealId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
            <form
              onSubmit={(e) => void handleSaveReceipt(e)}
              className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  Ghi nhận đợt thu hoa hồng
                </h2>
                <button
                  type="button"
                  onClick={() => setReceiptDealId(null)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {receiptError && (
                <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                  {receiptError}
                </div>
              )}
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Số tiền thực thu (VND)
                </label>
                <input
                  type="number"
                  min="1"
                  value={receiptAmount}
                  onChange={(e) => setReceiptAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Ngày thu
                  </label>
                  <input
                    type="date"
                    value={receiptDate}
                    onChange={(e) => setReceiptDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Phương thức
                  </label>
                  <select
                    value={receiptMethod}
                    onChange={(e) =>
                      setReceiptMethod(e.target.value as PaymentMethod)
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="BANK_TRANSFER">Chuyển khoản</option>
                    <option value="CASH">Tiền mặt</option>
                    <option value="OTHER">Khác</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Người thanh toán (Chủ nhà / Đầu chủ)
                </label>
                <input
                  type="text"
                  value={receiptPayer}
                  onChange={(e) => setReceiptPayer(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  placeholder="VD: Anh Hùng (Chủ nhà)"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReceiptDealId(null)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingReceipt}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {savingReceipt ? "Đang lưu..." : "Xác nhận thu tiền"}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Modal: Ghi nhận khoản Thu / Chi */}
        {showTxModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
            <form
              onSubmit={(e) => void handleSaveTx(e)}
              className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  Ghi nhận khoản Thu / Chi môi giới
                </h2>
                <button
                  type="button"
                  onClick={() => setShowTxModal(false)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {txError && (
                <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                  {txError}
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Loại
                  </label>
                  <select
                    value={txType}
                    onChange={(e) => {
                      const next = e.target.value as FinancialTxType;
                      setTxType(next);
                      setTxCategory(
                        next === "INCOME" ? "OTHER_INCOME" : "MARKETING",
                      );
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="EXPENSE">Khoản Chi</option>
                    <option value="INCOME">Khoản Thu khác</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Danh mục
                  </label>
                  <select
                    value={txCategory}
                    onChange={(e) =>
                      setTxCategory(e.target.value as FinancialTxCategory)
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    {txType === "EXPENSE" ? (
                      <>
                        <option value="MARKETING">Quảng cáo / Đăng tin</option>
                        <option value="VIEWING_COST">
                          Chi phí dẫn khách / Xăng xe
                        </option>
                        <option value="REFERRAL_SPLIT">
                          Chia hoa hồng / Giới thiệu
                        </option>
                        <option value="OFFICE">Văn phòng / Công cụ</option>
                        <option value="OTHER_EXPENSE">Chi phí khác</option>
                      </>
                    ) : (
                      <option value="OTHER_INCOME">Thu nhập khác</option>
                    )}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Số tiền (VND)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Ngày phát sinh
                  </label>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    required
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Phương thức thanh toán
                </label>
                <select
                  value={txMethod}
                  onChange={(e) => setTxMethod(e.target.value as PaymentMethod)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="BANK_TRANSFER">Chuyển khoản</option>
                  <option value="CASH">Tiền mặt</option>
                  <option value="OTHER">Khác</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Mô tả khoản thu/chi
                </label>
                <input
                  type="text"
                  value={txDesc}
                  onChange={(e) => setTxDesc(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  placeholder="VD: Chạy quảng cáo Batdongsan.com.vn tuần 3"
                  required
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowTxModal(false)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingTx}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {savingTx ? "Đang lưu..." : "Lưu bút toán"}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </PageContainer>
  );
}
