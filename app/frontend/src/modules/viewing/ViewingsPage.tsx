import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listCustomers } from "../customer/customerApi";
import { listProperties } from "../property/property.api";
import {
  createViewingApi,
  listViewingsApi,
  softDeleteViewingApi,
  VIEWING_OUTCOME_LABELS,
  type ViewingOutcome,
} from "./viewing.api";

export function ViewingsPage() {
  const queryClient = useQueryClient();
  const [outcomeFilter, setOutcomeFilter] = useState<ViewingOutcome | "">("");
  const [showCreate, setShowCreate] = useState(false);
  const [propertySearch, setPropertySearch] = useState("");
  const [propertyId, setPropertyId] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [appointmentId, setAppointmentId] = useState("");
  const [dealId, setDealId] = useState("");
  const [outcome, setOutcome] = useState<ViewingOutcome>("CONSIDERING");
  const [interestLevel, setInterestLevel] = useState("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const viewingsQuery = useQuery({
    queryKey: ["viewings", outcomeFilter],
    queryFn: () => listViewingsApi({ outcome: outcomeFilter }),
  });

  const propertiesQuery = useQuery({
    queryKey: ["properties", "viewing-select", propertySearch],
    queryFn: () =>
      listProperties({
        page: 1,
        pageSize: 50,
        ftsQuery: propertySearch.trim() || undefined,
      }),
    enabled: showCreate,
  });

  const customersQuery = useQuery({
    queryKey: ["customers", "viewing-select"],
    queryFn: () => listCustomers({ page: 1, pageSize: 100 }),
    enabled: showCreate,
  });

  const createMutation = useMutation({
    mutationFn: createViewingApi,
    onSuccess: () => {
      setShowCreate(false);
      setPropertyId("");
      setCustomerId("");
      setAppointmentId("");
      setDealId("");
      setInterestLevel("");
      setNotes("");
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ["viewings"] });
    },
    onError: (err: Error) => {
      setFormError(err.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: softDeleteViewingApi,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["viewings"] });
    },
  });

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!propertyId.trim() || !customerId.trim()) {
      setFormError("Vui lòng nhập Property ID và Customer ID.");
      return;
    }
    const parsedLevel =
      interestLevel.trim() === "" ? null : Number(interestLevel);
    createMutation.mutate({
      propertyId: propertyId.trim(),
      customerId: customerId.trim(),
      appointmentId: appointmentId.trim() || null,
      dealId: dealId.trim() || null,
      viewedAt: new Date().toISOString(),
      outcome,
      interestLevel: parsedLevel,
      notes: notes.trim() || null,
    });
  }

  return (
    <div className="w-full space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-text-primary">
            Lượt xem BĐS thực tế
          </h1>
          <p className="text-sm text-text-muted">
            Ghi nhận kết quả các buổi dẫn khách đi xem nhà thực tế (tách biệt
            với Lịch hẹn).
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
          {showCreate ? "Quay lại danh sách" : "+ Ghi nhận lượt xem"}
        </button>
      </div>

      {showCreate ? (
        <form
          onSubmit={handleCreate}
          className="space-y-4 rounded-lg border border-border bg-white p-5 shadow-sm"
        >
          <h2 className="text-base font-semibold">
            Ghi nhận lượt xem BĐS thực tế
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
              <input
                type="text"
                value={propertySearch}
                onChange={(e) => setPropertySearch(e.target.value)}
                placeholder="Gõ bất kỳ từ khóa: Tân Bình, BDS-5611, tên đường, dự án..."
                className="mb-1.5 w-full rounded-md border border-border px-3 py-1.5 text-xs"
              />
              <select
                value={propertyId}
                onChange={(e) => setPropertyId(e.target.value)}
                className="w-full rounded-md border border-border px-3 py-2 text-sm"
                required
              >
                <option value="">
                  {propertiesQuery.isFetching
                    ? "Đang tìm kiếm..."
                    : `-- Chọn bất động sản (${propertiesQuery.data?.items.length ?? 0} căn hiển thị) --`}
                </option>
                {(propertiesQuery.data?.items ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">
                Khách hàng *
              </label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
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
                Kết quả xem nhà *
              </label>
              <select
                value={outcome}
                onChange={(e) => setOutcome(e.target.value as ViewingOutcome)}
                className="w-full rounded-md border border-border px-3 py-2 text-sm"
              >
                {(Object.keys(VIEWING_OUTCOME_LABELS) as ViewingOutcome[]).map(
                  (o) => (
                    <option key={o} value={o}>
                      {VIEWING_OUTCOME_LABELS[o]}
                    </option>
                  ),
                )}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">
                Mức độ quan tâm (1–5)
              </label>
              <input
                type="number"
                min={1}
                max={5}
                value={interestLevel}
                onChange={(e) => setInterestLevel(e.target.value)}
                className="w-full rounded-md border border-border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">
                ID Lịch hẹn (tùy chọn — không gắn lịch Hủy/Không đến)
              </label>
              <input
                type="text"
                value={appointmentId}
                onChange={(e) => setAppointmentId(e.target.value)}
                className="w-full rounded-md border border-border px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">
                ID Giao dịch / Deal (tùy chọn)
              </label>
              <input
                type="text"
                value={dealId}
                onChange={(e) => setDealId(e.target.value)}
                className="w-full rounded-md border border-border px-3 py-2 text-sm"
              />
            </div>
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
              {createMutation.isPending ? "Đang lưu..." : "Lưu lượt xem"}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-white p-3">
            <label className="text-sm font-medium">Kết quả:</label>
            <select
              aria-label="Lọc kết quả xem nhà"
              value={outcomeFilter}
              onChange={(e) =>
                setOutcomeFilter(e.target.value as ViewingOutcome | "")
              }
              className="rounded-md border border-border px-3 py-1.5 text-sm"
            >
              <option value="">Tất cả kết quả</option>
              {(Object.keys(VIEWING_OUTCOME_LABELS) as ViewingOutcome[]).map(
                (o) => (
                  <option key={o} value={o}>
                    {VIEWING_OUTCOME_LABELS[o]}
                  </option>
                ),
              )}
            </select>
          </div>

          {viewingsQuery.isLoading ? (
            <div className="rounded-lg border border-border bg-white p-6 text-sm text-text-muted">
              Đang tải danh sách lượt xem...
            </div>
          ) : viewingsQuery.isError ? (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >
              Không thể tải danh sách lượt xem.
            </div>
          ) : (viewingsQuery.data?.items.length ?? 0) === 0 ? (
            <div className="rounded-lg border border-border bg-white p-8 text-center text-sm text-text-muted">
              Chưa có lượt xem BĐS thực tế nào.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border bg-white">
              <table className="min-w-full divide-y divide-border text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-text-muted">
                  <tr>
                    <th className="px-4 py-3">BĐS</th>
                    <th className="px-4 py-3">Khách hàng</th>
                    <th className="px-4 py-3">Kết quả</th>
                    <th className="px-4 py-3">Thời gian xem</th>
                    <th className="sticky right-0 bg-slate-50 px-4 py-3 text-right">
                      Thao tác
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {viewingsQuery.data!.items.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap px-4 py-3">
                        {v.propertyId}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {v.customerId}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium">
                          {VIEWING_OUTCOME_LABELS[v.outcome]}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-text-muted">
                        {new Date(v.viewedAt).toLocaleString("vi-VN")}
                      </td>
                      <td className="sticky right-0 whitespace-nowrap bg-white px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={deleteMutation.isPending}
                          onClick={() => deleteMutation.mutate(v.id)}
                          className="min-h-[32px] rounded-md border border-red-200 px-2.5 py-1 text-xs text-red-700 hover:bg-red-50"
                        >
                          Lưu trữ
                        </button>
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
