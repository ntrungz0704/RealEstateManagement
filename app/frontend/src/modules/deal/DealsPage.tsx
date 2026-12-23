import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listCustomers } from "../customer/customerApi";
import { listProperties } from "../property/property.api";
import {
  createDealApi,
  DEAL_STATUS_LABELS,
  listDealsApi,
  type DealStatus,
  type DealWarning,
} from "./deal.api";

function formatVnd(value: number | null): string {
  if (value === null || value === undefined) return "—";
  return `${value.toLocaleString("vi-VN")} đ`;
}

export function DealsPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<DealStatus | "">("");
  const [showCreate, setShowCreate] = useState(false);
  const [propertySearch, setPropertySearch] = useState("");
  const [propertyId, setPropertyId] = useState("");
  const [selectedPropertyLabel, setSelectedPropertyLabel] = useState("");
  const [primaryCustomerId, setPrimaryCustomerId] = useState("");
  const [transactionType, setTransactionType] = useState<"SALE" | "RENT">(
    "SALE",
  );
  const [coBuyerNotes, setCoBuyerNotes] = useState("");
  const [agreedPriceVnd, setAgreedPriceVnd] = useState("");
  const [notes, setNotes] = useState("");
  const [warnings, setWarnings] = useState<DealWarning[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  const dealsQuery = useQuery({
    queryKey: ["deals", statusFilter],
    queryFn: () => listDealsApi({ status: statusFilter }),
  });

  const propertiesQuery = useQuery({
    queryKey: ["properties", "deal-select", propertySearch],
    queryFn: () =>
      listProperties({
        page: 1,
        pageSize: 50,
        ftsQuery: propertySearch.trim() || undefined,
      }),
    enabled: showCreate,
  });

  const customersQuery = useQuery({
    queryKey: ["customers", "deal-select"],
    queryFn: () => listCustomers({ page: 1, pageSize: 100 }),
    enabled: showCreate,
  });

  const createMutation = useMutation({
    mutationFn: createDealApi,
    onSuccess: (res) => {
      setWarnings(res.warnings);
      setFormError(null);
      setShowCreate(false);
      setPropertyId("");
      setPrimaryCustomerId("");
      setCoBuyerNotes("");
      setAgreedPriceVnd("");
      setNotes("");
      void queryClient.invalidateQueries({ queryKey: ["deals"] });
    },
    onError: (err: Error) => {
      setFormError(err.message);
    },
  });

  function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!propertyId.trim() || !primaryCustomerId.trim()) {
      setFormError(
        "Vui lòng nhập mã BĐS (Property ID) và mã Khách hàng chính.",
      );
      return;
    }
    const parsedPrice =
      agreedPriceVnd.trim() === "" ? null : Number(agreedPriceVnd);
    if (
      parsedPrice !== null &&
      (!Number.isInteger(parsedPrice) || parsedPrice < 0)
    ) {
      setFormError("Giá thỏa thuận phải là số nguyên không âm (VND).");
      return;
    }
    createMutation.mutate({
      propertyId: propertyId.trim(),
      primaryCustomerId: primaryCustomerId.trim(),
      transactionType,
      coBuyerNotes: coBuyerNotes.trim() || null,
      agreedPriceVnd: parsedPrice,
      notes: notes.trim() || null,
    });
  }

  return (
    <div className="w-full space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-text-primary">
            Giao dịch (Deals)
          </h1>
          <p className="text-sm text-text-muted">
            Quản lý thương vụ từ đàm phán, đặt cọc đến hoàn tất.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowCreate((v) => !v);
            setFormError(null);
          }}
          className="min-h-[36px] rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          {showCreate ? "Quay lại danh sách" : "+ Tạo giao dịch mới"}
        </button>
      </div>

      {warnings.length > 0 && (
        <div
          role="status"
          className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
        >
          <p className="font-medium">Cảnh báo giao dịch đang hoạt động:</p>
          <ul className="mt-1 list-disc pl-5">
            {warnings.map((w) => (
              <li key={w.code}>{w.message}</li>
            ))}
          </ul>
        </div>
      )}

      {showCreate ? (
        <form
          onSubmit={handleCreateSubmit}
          className="space-y-4 rounded-lg border border-border bg-white p-5 shadow-sm"
        >
          <h2 className="text-base font-semibold">
            Tạo giao dịch mới (Mặc định: Đang thương lượng)
          </h2>
          {formError && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
            >
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium">
                Bất động sản *
              </label>
              {propertyId && selectedPropertyLabel ? (
                <div className="flex items-center justify-between gap-2 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-900">
                  <span className="truncate font-medium">{selectedPropertyLabel}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPropertyId("");
                      setSelectedPropertyLabel("");
                    }}
                    className="shrink-0 text-xs font-semibold text-blue-700 hover:underline"
                  >
                    Đổi căn
                  </button>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <input
                    type="text"
                    value={propertySearch}
                    onChange={(e) => setPropertySearch(e.target.value)}
                    placeholder="Gõ bất kỳ từ khóa: Tân Bình, BDS-5611, tên đường..."
                    className="w-full rounded-md border border-border px-3 py-2 text-sm"
                  />
                  <div className="max-h-44 overflow-y-auto rounded-md border border-slate-200 bg-slate-50/50 divide-y divide-slate-100">
                    {(propertiesQuery.data?.items ?? []).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setPropertyId(p.id);
                          setSelectedPropertyLabel(`${p.code} — ${p.title}`);
                        }}
                        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-blue-50"
                      >
                        <span className="truncate font-medium text-slate-800">
                          <span className="font-semibold text-blue-700">{p.code}</span> — {p.title}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">
                Khách hàng chính *
              </label>
              <select
                value={primaryCustomerId}
                onChange={(e) => setPrimaryCustomerId(e.target.value)}
                className="w-full rounded-md border border-border px-3 py-2 text-sm"
                required
              >
                <option value="">-- Chọn khách hàng --</option>
                {(customersQuery.data?.items ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} {c.phone ? `(${c.phone})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">
                Loại giao dịch
              </label>
              <select
                value={transactionType}
                onChange={(e) =>
                  setTransactionType(e.target.value as "SALE" | "RENT")
                }
                className="w-full rounded-md border border-border px-3 py-2 text-sm"
              >
                <option value="SALE">Mua bán</option>
                <option value="RENT">Cho thuê</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">
                Giá thỏa thuận (VND)
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={agreedPriceVnd}
                onChange={(e) => setAgreedPriceVnd(e.target.value)}
                placeholder="Ví dụ: 5000000000"
                className="w-full rounded-md border border-border px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">
              Người đồng mua (nếu có)
            </label>
            <input
              type="text"
              value={coBuyerNotes}
              onChange={(e) => setCoBuyerNotes(e.target.value)}
              placeholder="Ghi chú người đồng mua"
              className="w-full rounded-md border border-border px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Ghi chú</label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-md border border-border px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="min-h-[36px] rounded-md border border-border px-4 py-2 text-sm"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="min-h-[36px] rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {createMutation.isPending ? "Đang tạo..." : "Lưu giao dịch"}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-white p-3">
            <label className="text-sm font-medium">Trạng thái:</label>
            <select
              aria-label="Lọc trạng thái giao dịch"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as DealStatus | "")
              }
              className="rounded-md border border-border px-3 py-1.5 text-sm"
            >
              <option value="">Tất cả trạng thái</option>
              {(Object.keys(DEAL_STATUS_LABELS) as DealStatus[]).map((st) => (
                <option key={st} value={st}>
                  {DEAL_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>

          {dealsQuery.isLoading ? (
            <div className="rounded-lg border border-border bg-white p-6 text-sm text-text-muted">
              Đang tải danh sách giao dịch...
            </div>
          ) : dealsQuery.isError ? (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >
              Không thể tải danh sách giao dịch.
            </div>
          ) : (dealsQuery.data?.items.length ?? 0) === 0 ? (
            <div className="rounded-lg border border-border bg-white p-8 text-center text-sm text-text-muted">
              Chưa có giao dịch nào. Hãy bấm &ldquo;+ Tạo giao dịch mới&rdquo;
              để bắt đầu.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border bg-white">
              <table className="min-w-full divide-y divide-border text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-text-muted">
                  <tr>
                    <th className="px-4 py-3">Mã Deal</th>
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-4 py-3">Giá thỏa thuận</th>
                    <th className="px-4 py-3">Tiền cọc tham chiếu</th>
                    <th className="px-4 py-3">Cập nhật</th>
                    <th className="sticky right-0 bg-slate-50 px-4 py-3 text-right">
                      Thao tác
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {dealsQuery.data!.items.map((deal) => (
                    <tr key={deal.id} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap px-4 py-3 font-medium">
                        {deal.code}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium">
                          {DEAL_STATUS_LABELS[deal.status]}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {formatVnd(deal.agreedPriceVnd)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {formatVnd(deal.depositAmountVnd)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-text-muted">
                        {new Date(deal.updatedAt).toLocaleDateString("vi-VN")}
                      </td>
                      <td className="sticky right-0 whitespace-nowrap bg-white px-4 py-3 text-right">
                        <Link
                          to={`/deals/${deal.id}`}
                          className="inline-flex min-h-[32px] items-center rounded-md border border-border px-3 py-1 text-xs font-medium hover:bg-slate-100"
                        >
                          Xem chi tiết
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
