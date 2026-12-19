import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageContainer } from "../../components/layout/PageContainer";
import { PageHeader } from "../../components/layout/PageHeader";
import {
  fetchShortlist,
  removeFromShortlist,
  updateShortlistNote,
  type ShortlistItem,
} from "./shortlistApi";

function formatPriceVnd(price: number | null): string {
  if (price === null) return "—";
  if (price >= 1_000_000_000) {
    return `${(price / 1_000_000_000).toFixed(2).replace(/\.00$/, "")} tỷ`;
  }
  if (price >= 1_000_000) {
    return `${Math.round(price / 1_000_000)} triệu`;
  }
  return price.toLocaleString("vi-VN");
}

export function ShortlistPage() {
  const queryClient = useQueryClient();
  const [editingPropertyId, setEditingPropertyId] = useState<string | null>(
    null,
  );
  const [noteDraft, setNoteDraft] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  const shortlistQuery = useQuery({
    queryKey: ["shortlist"],
    queryFn: fetchShortlist,
  });

  const updateNoteMutation = useMutation({
    mutationFn: ({
      propertyId,
      note,
    }: {
      propertyId: string;
      note: string | null;
    }) => updateShortlistNote(propertyId, note),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["shortlist"] });
      setEditingPropertyId(null);
      setNoteDraft("");
      setNoteError(null);
    },
    onError: (err) => {
      setNoteError(
        err instanceof Error ? err.message : "Không thể cập nhật ghi chú.",
      );
    },
  });

  const removeMutation = useMutation({
    mutationFn: (propertyId: string) => removeFromShortlist(propertyId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["shortlist"] });
      setConfirmRemoveId(null);
    },
  });

  const startEditNote = (item: ShortlistItem) => {
    setEditingPropertyId(item.propertyId);
    setNoteDraft(item.note ?? "");
    setNoteError(null);
  };

  const handleSaveNote = (propertyId: string) => {
    const trimmed = noteDraft.trim();
    if (trimmed.length > 500) {
      setNoteError("Ghi chú tối đa 500 ký tự.");
      return;
    }
    updateNoteMutation.mutate({
      propertyId,
      note: trimmed.length === 0 ? null : trimmed,
    });
  };

  const items = shortlistQuery.data ?? [];

  return (
    <PageContainer>
      <PageHeader
        title="Shortlist"
        description="Danh sách bất động sản cá nhân đang theo dõi và ghi chú ưu tiên."
        actions={
          <Link
            to="/properties"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Tìm thêm BĐS
          </Link>
        }
      />

      {shortlistQuery.isLoading ? (
        <div
          className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500"
          data-testid="shortlist-loading"
        >
          Đang tải danh sách Shortlist...
        </div>
      ) : shortlistQuery.isError ? (
        <div
          className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800"
          role="alert"
        >
          <p className="font-medium">Không thể tải danh sách Shortlist.</p>
          <button
            type="button"
            onClick={() => void shortlistQuery.refetch()}
            className="mt-3 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-800"
          >
            Thử lại
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-sm font-medium text-slate-800">
            Chưa có bất động sản nào trong Shortlist.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Mở chi tiết bất động sản trong Kho BĐS để thêm vào danh sách theo
            dõi.
          </p>
          <Link
            to="/properties"
            className="mt-4 inline-block rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Đi tới Kho BĐS
          </Link>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Bất động sản</th>
                <th className="px-4 py-3">Giá / Diện tích</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3">Ghi chú</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => {
                const isEditing = editingPropertyId === item.propertyId;
                const isConfirming = confirmRemoveId === item.propertyId;
                return (
                  <tr key={item.id} className="align-top hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">
                        {item.propertyMissing ? (
                          <span>BĐS không còn tồn tại ({item.propertyId})</span>
                        ) : (
                          <Link
                            to={`/properties/${item.propertyId}`}
                            className="hover:underline"
                          >
                            {item.propertyTitle ?? item.propertyId}
                          </Link>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {item.propertyCode ?? "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      <div>{formatPriceVnd(item.price)}</div>
                      <div className="text-xs text-slate-500">
                        {item.area !== null ? `${item.area} m²` : "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {item.propertyDeleted && (
                          <span className="inline-flex rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-medium text-rose-800">
                            BĐS đã xóa
                          </span>
                        )}
                        {item.availabilityStatus && (
                          <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                            {item.availabilityStatus}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="min-w-[220px] px-4 py-3">
                      {isEditing ? (
                        <div className="space-y-2">
                          <textarea
                            value={noteDraft}
                            onChange={(e) => setNoteDraft(e.target.value)}
                            rows={2}
                            maxLength={520}
                            aria-label="Ghi chú Shortlist"
                            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-500 focus:outline-none"
                            placeholder="Nhập ghi chú (tối đa 500 ký tự)..."
                          />
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span>{noteDraft.trim().length}/500</span>
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingPropertyId(null)}
                                className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
                              >
                                Hủy
                              </button>
                              <button
                                type="button"
                                disabled={updateNoteMutation.isPending}
                                onClick={() => handleSaveNote(item.propertyId)}
                                className="rounded bg-slate-900 px-2 py-1 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                              >
                                Lưu
                              </button>
                            </div>
                          </div>
                          {noteError && (
                            <p className="text-xs text-rose-600">{noteError}</p>
                          )}
                        </div>
                      ) : (
                        <div className="text-xs text-slate-700">
                          {item.note ? (
                            <p className="whitespace-pre-wrap">{item.note}</p>
                          ) : (
                            <span className="text-slate-400">
                              Chưa có ghi chú
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        {!isEditing && (
                          <button
                            type="button"
                            onClick={() => startEditNote(item)}
                            className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            {item.note ? "Sửa ghi chú" : "Thêm ghi chú"}
                          </button>
                        )}
                        {isConfirming ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={removeMutation.isPending}
                              onClick={() =>
                                removeMutation.mutate(item.propertyId)
                              }
                              className="rounded bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
                            >
                              Xác nhận gỡ
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveId(null)}
                              className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveId(item.propertyId)}
                            className="rounded border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                          >
                            Gỡ
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </PageContainer>
  );
}