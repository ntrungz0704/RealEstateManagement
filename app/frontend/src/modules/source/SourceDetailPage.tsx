import { ArrowLeft, Pencil, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { PageContainer } from "../../components/layout/PageContainer";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  deleteSource,
  getSourceById,
  SOURCE_TYPE_LABELS,
  updateSource,
  type CreateSourcePayload,
  type PropertySource,
} from "./source.api";
import { SourceFormDrawer } from "./SourceFormDrawer";

interface SourceDetailPageProps {
  onSessionExpired: () => void;
}

export function SourceDetailPage({ onSessionExpired }: SourceDetailPageProps) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [source, setSource] = useState<PropertySource | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);

  const fetchDetail = useCallback(async () => {
    if (!id) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setNotFound(false);
    setError(null);
    try {
      const data = await getSourceById(id);
      setSource(data);
    } catch (err: unknown) {
      if (err instanceof Error && err.message === "UNAUTHORIZED") {
        onSessionExpired();
        return;
      }
      const msg =
        err instanceof Error
          ? err.message
          : "Không thể tải chi tiết nguồn hàng.";
      if (msg.includes("Không tìm thấy")) {
        setNotFound(true);
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }, [id, onSessionExpired]);

  useEffect(() => {
    void fetchDetail();
  }, [fetchDetail]);

  async function handleUpdate(payload: CreateSourcePayload): Promise<void> {
    if (!source) return;
    setFormSubmitting(true);
    setFormError(null);
    setFeedback(null);
    try {
      const updated = await updateSource(source.id, payload);
      setSource(updated);
      setDrawerOpen(false);
      setFeedback("Đã cập nhật Source Profile thành công.");
    } catch (err: unknown) {
      if (err instanceof Error && err.message === "UNAUTHORIZED") {
        onSessionExpired();
        return;
      }
      setFormError(
        err instanceof Error
          ? err.message
          : "Không thể cập nhật Source Profile.",
      );
    } finally {
      setFormSubmitting(false);
    }
  }

  async function handleConfirmDelete(): Promise<void> {
    if (!source) return;
    setDeleteSubmitting(true);
    setError(null);
    try {
      await deleteSource(source.id);
      navigate("/sources", { replace: true });
    } catch (err: unknown) {
      if (err instanceof Error && err.message === "UNAUTHORIZED") {
        onSessionExpired();
        return;
      }
      setError(
        err instanceof Error ? err.message : "Không thể xóa Source Profile.",
      );
      setDeleteConfirmOpen(false);
    } finally {
      setDeleteSubmitting(false);
    }
  }

  if (loading) {
    return (
      <PageContainer>
        <div className="rounded-lg border border-border-subtle bg-surface p-8 text-center text-sm text-text-muted">
          Đang tải chi tiết nguồn hàng...
        </div>
      </PageContainer>
    );
  }

  if (notFound) {
    return (
      <PageContainer>
        <div className="rounded-lg border border-border-subtle bg-surface p-8 text-center">
          <h1 className="text-lg font-semibold text-text-primary">
            Không tìm thấy Source Profile
          </h1>
          <p className="mt-2 text-sm text-text-secondary">
            Nguồn hàng này không tồn tại hoặc đã bị lưu trữ (xóa mềm).
          </p>
          <Link
            to="/sources"
            className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay lại danh sách nguồn hàng</span>
          </Link>
        </div>
      </PageContainer>
    );
  }

  if (error || !source) {
    return (
      <PageContainer>
        <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-red-700">
          <p role="alert">
            {error ?? "Đã xảy ra lỗi khi tải chi tiết nguồn hàng."}
          </p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => void fetchDetail()}
              className="rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
            >
              Thử lại
            </button>
            <Link
              to="/sources"
              className="rounded-md border border-border-strong bg-white px-3 py-1.5 text-xs font-medium text-text-primary hover:bg-subtle"
            >
              Quay lại danh sách
            </Link>
          </div>
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/sources"
              aria-label="Quay lại danh sách nguồn hàng"
              className="inline-flex items-center gap-1 rounded-md border border-border-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-text-primary hover:bg-subtle"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Quay lại</span>
            </Link>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-text-muted">
                SRC-002
              </p>
              <h1 className="text-xl font-semibold text-text-primary">
                {source.name}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-border-strong bg-surface px-3 py-1.5 text-sm font-medium text-text-primary hover:bg-subtle"
            >
              <Pencil className="h-4 w-4" />
              <span>Chỉnh sửa</span>
            </button>
            <button
              type="button"
              onClick={() => setDeleteConfirmOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-100"
            >
              <Trash2 className="h-4 w-4" />
              <span>Xóa nguồn</span>
            </button>
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className="rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-800"
          >
            {feedback}
          </div>
        )}

        <div className="grid gap-6 desktop:grid-cols-3">
          {/* Left: Source Profile Summary */}
          <section className="rounded-lg border border-border-subtle bg-surface p-5 desktop:col-span-1">
            <h2 className="text-sm font-semibold text-text-primary">
              Thông tin Source Profile
            </h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-text-secondary">Phân loại:</dt>
                <dd className="font-medium text-text-primary">
                  {SOURCE_TYPE_LABELS[source.sourceType]}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-text-secondary">Độ tin cậy:</dt>
                <dd className="font-medium tabular-nums text-text-primary">
                  {source.trustScore} / 5
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-text-secondary">Trạng thái:</dt>
                <dd className="font-medium text-text-primary">
                  {source.isActive ? "Đang hoạt động" : "Ngưng hoạt động"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-text-secondary">Ngày tạo:</dt>
                <dd className="tabular-nums text-text-primary">
                  {new Date(source.createdAt).toLocaleString("vi-VN")}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-text-secondary">Cập nhật lần cuối:</dt>
                <dd className="tabular-nums text-text-primary">
                  {new Date(source.updatedAt).toLocaleString("vi-VN")}
                </dd>
              </div>
              <div>
                <dt className="text-text-secondary">Ghi chú:</dt>
                <dd className="mt-1 whitespace-pre-wrap rounded bg-canvas p-2.5 text-xs text-text-primary">
                  {source.notes || "Không có ghi chú."}
                </dd>
              </div>
            </dl>
          </section>

          {/* Right: Prepared sections for dependent modules */}
          <div className="space-y-6 desktop:col-span-2">
            <section className="rounded-lg border border-border-subtle bg-surface p-5">
              <h2 className="text-sm font-semibold text-text-primary">
                BĐS thuộc nguồn này
              </h2>
              <p className="mt-2 text-sm text-text-secondary">
                Chưa có dữ liệu — module Kho BĐS (`PBI-004`) và liên kết
                `SourceRecord` (`PBI-009`) chưa được triển khai.
              </p>
            </section>

            <section className="rounded-lg border border-border-subtle bg-surface p-5">
              <h2 className="text-sm font-semibold text-text-primary">
                Lịch sử thu thập (CrawlJob History)
              </h2>
              <p className="mt-2 text-sm text-text-secondary">
                Chưa có dữ liệu — module Thu thập dữ liệu &amp; Crawler
                (`PBI-009` / `PBI-011`) chưa được triển khai.
              </p>
            </section>
          </div>
        </div>

        {/* SRC-003 Edit Drawer */}
        <SourceFormDrawer
          key={source.id + (drawerOpen ? "-open" : "-closed")}
          open={drawerOpen}
          initialSource={source}
          submitting={formSubmitting}
          error={formError}
          onClose={() => setDrawerOpen(false)}
          onSubmit={handleUpdate}
        />

        {/* Delete Confirmation Modal */}
        {deleteConfirmOpen && (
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
                <strong>{source.name}</strong>? Dữ liệu lịch sử liên kết sẽ được
                bảo toàn.
              </p>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteConfirmOpen(false)}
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
    </PageContainer>
  );
}
