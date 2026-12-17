import { Eye, Pencil, Plus, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  createSource,
  deleteSource,
  listSources,
  SOURCE_TYPE_LABELS,
  updateSource,
  type CreateSourcePayload,
  type PropertySource,
} from "./source.api";
import { SourceFormDrawer } from "./SourceFormDrawer";

interface SourceListPageProps {
  onSessionExpired: () => void;
}

export function SourceListPage({ onSessionExpired }: SourceListPageProps) {
  const [sources, setSources] = useState<PropertySource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingSource, setEditingSource] = useState<PropertySource | null>(
    null,
  );
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [detailSource, setDetailSource] = useState<PropertySource | null>(null);
  const [deletingSource, setDeletingSource] = useState<PropertySource | null>(
    null,
  );
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);

  const fetchSources = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await listSources();
      setSources(items);
    } catch (err: unknown) {
      if (err instanceof Error && err.message === "UNAUTHORIZED") {
        onSessionExpired();
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải danh sách nguồn hàng.",
      );
    } finally {
      setLoading(false);
    }
  }, [onSessionExpired]);

  useEffect(() => {
    void fetchSources();
  }, [fetchSources]);

  async function handleSaveSource(payload: CreateSourcePayload): Promise<void> {
    setFormSubmitting(true);
    setFormError(null);
    setFeedback(null);
    try {
      if (editingSource) {
        await updateSource(editingSource.id, payload);
        setFeedback("Đã cập nhật Source Profile thành công.");
      } else {
        await createSource(payload);
        setFeedback("Đã tạo Source Profile mới thành công.");
      }
      setDrawerOpen(false);
      setEditingSource(null);
      await fetchSources();
    } catch (err: unknown) {
      if (err instanceof Error && err.message === "UNAUTHORIZED") {
        onSessionExpired();
        return;
      }
      setFormError(
        err instanceof Error ? err.message : "Không thể lưu Source Profile.",
      );
    } finally {
      setFormSubmitting(false);
    }
  }

  async function handleConfirmDelete(): Promise<void> {
    if (!deletingSource) return;
    setDeleteSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      await deleteSource(deletingSource.id);
      setDeletingSource(null);
      if (detailSource?.id === deletingSource.id) {
        setDetailSource(null);
      }
      setFeedback("Đã lưu trữ (xóa mềm) Source Profile thành công.");
      await fetchSources();
    } catch (err: unknown) {
      if (err instanceof Error && err.message === "UNAUTHORIZED") {
        onSessionExpired();
        return;
      }
      setError(
        err instanceof Error ? err.message : "Không thể xóa Source Profile.",
      );
      setDeletingSource(null);
    } finally {
      setDeleteSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-text-primary">
            Nguồn hàng (Source Profiles)
          </h1>
          <p className="text-sm text-text-secondary">
            Quản lý danh sách nguồn cung cấp BĐS và mức độ tin cậy của từng
            nguồn.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingSource(null);
            setFormError(null);
            setDrawerOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-2 text-sm font-medium text-white hover:bg-accent-hover"
        >
          <Plus className="h-4 w-4" />
          <span>Thêm nguồn hàng</span>
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className="rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-800"
        >
          {feedback}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void fetchSources()}
            className="rounded border border-red-300 px-2.5 py-1 text-xs font-medium hover:bg-red-100"
          >
            Thử lại
          </button>
        </div>
      )}

      {loading && (
        <div className="rounded-lg border border-border-subtle bg-surface p-8 text-center text-sm text-text-muted">
          Đang tải danh sách nguồn hàng...
        </div>
      )}

      {!loading && !error && sources.length === 0 && (
        <div className="rounded-lg border border-border-subtle bg-surface p-10 text-center">
          <p className="text-base font-medium text-text-primary">
            Chưa có nguồn hàng nào
          </p>
          <p className="mt-1 text-sm text-text-secondary">
            Tạo Source Profile đầu tiên để theo dõi độ tin cậy và liên kết với
            kho BĐS.
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingSource(null);
              setFormError(null);
              setDrawerOpen(true);
            }}
            className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover"
          >
            <Plus className="h-4 w-4" />
            <span>Tạo nguồn hàng đầu tiên</span>
          </button>
        </div>
      )}

      {!loading && sources.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-border-subtle bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border-subtle bg-subtle text-xs font-semibold uppercase text-text-secondary">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Tên nguồn
                </th>
                <th scope="col" className="px-4 py-3">
                  Phân loại
                </th>
                <th scope="col" className="px-4 py-3">
                  Độ tin cậy
                </th>
                <th scope="col" className="px-4 py-3">
                  Trạng thái
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {sources.map((src) => (
                <tr key={src.id} className="hover:bg-subtle/50">
                  <td className="px-4 py-3 font-medium text-text-primary">
                    {src.name}
                  </td>
                  <td className="px-4 py-3 text-text-secondary">
                    {SOURCE_TYPE_LABELS[src.sourceType]}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-text-primary">
                    {src.trustScore} / 5
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        src.isActive
                          ? "inline-block rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-medium text-green-700"
                          : "inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-text-muted"
                      }
                    >
                      {src.isActive ? "Đang hoạt động" : "Ngưng hoạt động"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDetailSource(src)}
                        aria-label={`Xem chi tiết ${src.name}`}
                        className="rounded p-1.5 text-text-secondary hover:bg-subtle hover:text-text-primary"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSource(src);
                          setFormError(null);
                          setDrawerOpen(true);
                        }}
                        aria-label={`Chỉnh sửa ${src.name}`}
                        className="rounded p-1.5 text-text-secondary hover:bg-subtle hover:text-text-primary"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingSource(src)}
                        aria-label={`Xóa ${src.name}`}
                        className="rounded p-1.5 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* SRC-003 Create/Edit Drawer */}
      <SourceFormDrawer
        key={editingSource?.id ?? (drawerOpen ? "create" : "closed")}
        open={drawerOpen}
        initialSource={editingSource}
        submitting={formSubmitting}
        error={formError}
        onClose={() => {
          setDrawerOpen(false);
          setEditingSource(null);
        }}
        onSubmit={handleSaveSource}
      />

      {/* SRC-002 Detail Modal */}
      {detailSource && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Chi tiết nguồn ${detailSource.name}`}
            className="w-full max-w-md rounded-xl border border-border-subtle bg-surface p-5 shadow-xl"
          >
            <div className="flex items-start justify-between border-b border-border-subtle pb-3">
              <div>
                <p className="text-xs font-medium uppercase text-text-muted">
                  SRC-002
                </p>
                <h2 className="text-lg font-semibold text-text-primary">
                  {detailSource.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailSource(null)}
                aria-label="Đóng chi tiết"
                className="rounded p-1 text-text-muted hover:bg-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-text-secondary">Phân loại:</dt>
                <dd className="font-medium">
                  {SOURCE_TYPE_LABELS[detailSource.sourceType]}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-text-secondary">Độ tin cậy:</dt>
                <dd className="font-medium tabular-nums">
                  {detailSource.trustScore} / 5
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-text-secondary">Trạng thái:</dt>
                <dd className="font-medium">
                  {detailSource.isActive ? "Đang hoạt động" : "Ngưng hoạt động"}
                </dd>
              </div>
              <div>
                <dt className="text-text-secondary">Ghi chú:</dt>
                <dd className="mt-1 whitespace-pre-wrap rounded bg-canvas p-2.5 text-xs text-text-primary">
                  {detailSource.notes || "Không có ghi chú."}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingSource && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Xác nhận xóa nguồn hàng"
            className="w-full max-w-md rounded-xl border border-border-subtle bg-surface p-5 shadow-xl"
          >
            <h2 className="text-base font-semibold text-text-primary">
              Xác nhận xóa Source Profile
            </h2>
            <p className="mt-2 text-sm text-text-secondary">
              Bạn có chắc chắn muốn lưu trữ (xóa mềm) nguồn hàng{" "}
              <strong>{deletingSource.name}</strong>? Dữ liệu lịch sử liên kết
              sẽ được bảo toàn.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingSource(null)}
                disabled={deleteSubmitting}
                className="rounded-md border border-border-strong px-3.5 py-1.5 text-sm font-medium hover:bg-subtle"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={deleteSubmitting}
                className="rounded-md bg-red-600 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deleteSubmitting ? "Đang xóa..." : "Xác nhận xóa"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
