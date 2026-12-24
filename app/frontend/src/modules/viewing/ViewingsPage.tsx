import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listCustomers } from "../customer/customerApi";
import { listDealsApi } from "../deal/deal.api";
import { listAppointments } from "../followup/followupApi";
import { listProperties } from "../property/property.api";
import {
  createViewingApi,
  listViewingsApi,
  softDeleteViewingApi,
  updateViewingApi,
  VIEWING_OUTCOME_LABELS,
  type PropertyViewingRecord,
  type ViewingOutcome,
} from "./viewing.api";

export function ViewingsPage() {
  const queryClient = useQueryClient();
  const [outcomeFilter, setOutcomeFilter] = useState<ViewingOutcome | "">("");
  const [showCreate, setShowCreate] = useState(false);
  const [propertySearch, setPropertySearch] = useState("");
  const [propertyId, setPropertyId] = useState("");
  const [selectedPropertyLabel, setSelectedPropertyLabel] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [appointmentId, setAppointmentId] = useState("");
  const [dealId, setDealId] = useState("");
  const [viewedAtLocal, setViewedAtLocal] = useState(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [outcome, setOutcome] = useState<ViewingOutcome>("CONSIDERING");
  const [interestLevel, setInterestLevel] = useState("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [editingViewing, setEditingViewing] = useState<PropertyViewingRecord | null>(null);
  const [editOutcome, setEditOutcome] = useState<ViewingOutcome>("CONSIDERING");
  const [editInterest, setEditInterest] = useState("");
  const [editNotes, setEditNotes] = useState("");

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

  const appointmentsQuery = useQuery({
    queryKey: ["appointments", "viewing-select", customerId],
    queryFn: () => listAppointments({ customerId }),
    enabled: showCreate && Boolean(customerId),
  });

  const dealsQuery = useQuery({
    queryKey: ["deals", "viewing-select"],
    queryFn: () => listDealsApi({ page: 1, pageSize: 100 }),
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

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      outcome: nextOutcome,
      interestLevel: nextInterest,
      notes: nextNotes,
    }: {
      id: string;
      outcome: ViewingOutcome;
      interestLevel: number | null;
      notes: string | null;
    }) => updateViewingApi(id, { outcome: nextOutcome, interestLevel: nextInterest, notes: nextNotes }),
    onSuccess: () => {
      setEditingViewing(null);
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
    const viewedAtIso = viewedAtLocal
      ? new Date(viewedAtLocal).toISOString()
      : new Date().toISOString();
    createMutation.mutate({
      propertyId: propertyId.trim(),
      customerId: customerId.trim(),
      appointmentId: appointmentId.trim() || null,
      dealId: dealId.trim() || null,
      viewedAt: viewedAtIso,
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
                    placeholder="Gõ bất kỳ từ khóa: Tân Bình, BDS-5611, tên đường, dự án..."
                    className="w-full rounded-md border border-border px-3 py-2 text-sm"
                  />
                  <div className="max-h-48 overflow-y-auto rounded-md border border-slate-200 bg-slate-50/50 divide-y divide-slate-100">
                    {propertiesQuery.isFetching ? (
                      <div className="p-2.5 text-xs text-slate-500">Đang tìm kiếm...</div>
                    ) : (propertiesQuery.data?.items ?? []).length === 0 ? (
                      <div className="p-2.5 text-xs text-slate-500">Không tìm thấy BĐS phù hợp.</div>
                    ) : (
                      (propertiesQuery.data?.items ?? []).map((p) => (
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
                      ))
                    )}
                  </div>
                </div>
              )}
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
                Ngày & giờ hẹn / xem nhà *
              </label>
              <input
                type="datetime-local"
                value={viewedAtLocal}
                onChange={(e) => setViewedAtLocal(e.target.value)}
                className="w-full rounded-md border border-border px-3 py-2 text-sm"
                required
              />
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
                Lịch hẹn liên kết (tùy chọn)
              </label>
              <select
                value={appointmentId}
                onChange={(e) => setAppointmentId(e.target.value)}
                className="w-full rounded-md border border-border px-3 py-2 text-sm"
                disabled={!customerId}
              >
                <option value="">
                  {!customerId
                    ? "-- Chọn khách hàng trước (hoặc để trống) --"
                    : (appointmentsQuery.data?.items ?? []).filter(
                          (a) => a.status !== "CANCELLED" && a.status !== "NO_SHOW",
                        ).length === 0
                      ? "-- Khách chưa có lịch hẹn (để trống) --"
                      : "-- Không gắn lịch hẹn --"}
                </option>
                {(appointmentsQuery.data?.items ?? [])
                  .filter((a) => a.status !== "CANCELLED" && a.status !== "NO_SHOW")
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {new Date(a.scheduledAt).toLocaleString("vi-VN")} — {a.notes || "Lịch hẹn"}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">
                Giao dịch / Deal liên kết (tùy chọn)
              </label>
              <select
                value={dealId}
                onChange={(e) => setDealId(e.target.value)}
                className="w-full rounded-md border border-border px-3 py-2 text-sm"
              >
                <option value="">
                  {(dealsQuery.data?.items ?? []).length === 0
                    ? "-- Chưa có giao dịch nào (để trống) --"
                    : "-- Không gắn giao dịch --"}
                </option>
                {(dealsQuery.data?.items ?? []).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.status}
                  </option>
                ))}
              </select>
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
                    <th className="bg-slate-50 px-4 py-3 text-right lg:sticky lg:right-0">
                      Thao tác
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {viewingsQuery.data!.items.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50">
                      <td className="max-w-xs px-4 py-3">
                        <Link
                          to={`/properties/${v.propertyId}`}
                          className="block truncate font-medium text-blue-700 hover:underline"
                          title={v.propertyTitle ?? v.propertyId}
                        >
                          {v.propertyCode ? `${v.propertyCode} — ${v.propertyTitle ?? ""}` : v.propertyId}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <Link
                          to="/customers"
                          className="font-medium text-slate-800 hover:text-blue-700 hover:underline"
                        >
                          {v.customerName ?? v.customerId}
                        </Link>
                        {v.customerPhone && (
                          <span className="ml-1.5 text-xs text-slate-500">({v.customerPhone})</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium">
                          {VIEWING_OUTCOME_LABELS[v.outcome]}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-text-muted">
                        {new Date(v.viewedAt).toLocaleString("vi-VN")}
                      </td>
                      <td className="whitespace-nowrap bg-white px-4 py-3 text-right lg:sticky lg:right-0">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingViewing(v);
                              setEditOutcome(v.outcome);
                              setEditInterest(v.interestLevel != null ? String(v.interestLevel) : "");
                              setEditNotes(v.notes ?? "");
                            }}
                            className="min-h-[32px] rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
                          >
                            Cập nhật
                          </button>
                          <button
                            type="button"
                            disabled={deleteMutation.isPending}
                            onClick={() => deleteMutation.mutate(v.id)}
                            className="min-h-[32px] rounded-md border border-red-200 px-2.5 py-1 text-xs text-red-700 hover:bg-red-50"
                          >
                            Lưu trữ
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {editingViewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Cập nhật kết quả buổi xem nhà
                </h3>
                <p className="text-xs text-slate-500">
                  {editingViewing.propertyCode ? `${editingViewing.propertyCode} — ${editingViewing.propertyTitle ?? ""}` : editingViewing.propertyId} • Khách: {editingViewing.customerName ?? editingViewing.customerId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingViewing(null)}
                className="text-xs text-slate-500 hover:text-slate-800"
              >
                Đóng
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Kết quả xem nhà</label>
                <select
                  value={editOutcome}
                  onChange={(e) => setEditOutcome(e.target.value as ViewingOutcome)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                >
                  {(["CONSIDERING", "INTERESTED", "OFFERED", "NOT_SUITABLE"] as ViewingOutcome[]).map((o, idx) => {
                    const order: ViewingOutcome[] = ["CONSIDERING", "INTERESTED", "OFFERED", "NOT_SUITABLE"];
                    const curIdx = order.indexOf(editingViewing.outcome);
                    const isTerminal = editingViewing.outcome === "OFFERED" || editingViewing.outcome === "NOT_SUITABLE";
                    const isAllowed =
                      o === editingViewing.outcome ||
                      (!isTerminal && (o === "NOT_SUITABLE" || idx === curIdx + 1));
                    return (
                      <option key={o} value={o} disabled={!isAllowed}>
                        {VIEWING_OUTCOME_LABELS[o]}
                        {!isAllowed && idx < curIdx
                          ? " (đã qua)"
                          : !isAllowed && idx > curIdx + 1
                            ? " (chưa tới bước)"
                            : ""}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Mức độ quan tâm (1–5)</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={editInterest}
                  onChange={(e) => setEditInterest(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Ghi chú sau buổi xem (nhận xét, mong muốn thêm của khách...)
              </label>
              <textarea
                rows={4}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="VD: Khách thích hướng nhà, muốn thương lượng thêm 200tr, hẹn cuối tuần dẫn vợ đi xem lại..."
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingViewing(null)}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={updateMutation.isPending}
                onClick={() =>
                  updateMutation.mutate({
                    id: editingViewing.id,
                    outcome: editOutcome,
                    interestLevel: editInterest.trim() ? Number(editInterest) : null,
                    notes: editNotes.trim() || null,
                  })
                }
                className="rounded-md bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {updateMutation.isPending ? "Đang lưu..." : "Lưu cập nhật"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
