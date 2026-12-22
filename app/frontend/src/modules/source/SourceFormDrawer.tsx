import { X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ModalPortal } from "../../components/ModalPortal";
import {
  SOURCE_TYPES,
  SOURCE_TYPE_LABELS,
  type CreateSourcePayload,
  type PropertySource,
  type SourceType,
} from "./source.api";

interface SourceFormDrawerProps {
  open: boolean;
  initialSource: PropertySource | null;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (payload: CreateSourcePayload) => Promise<void>;
}

export function SourceFormDrawer({
  open,
  initialSource,
  submitting,
  error,
  onClose,
  onSubmit,
}: SourceFormDrawerProps) {
  const [name, setName] = useState(initialSource?.name ?? "");
  const [sourceType, setSourceType] = useState<SourceType>(
    initialSource?.sourceType ?? "MANUAL",
  );
  const [trustScore, setTrustScore] = useState<number>(
    initialSource?.trustScore ?? 3,
  );
  const [isActive, setIsActive] = useState<boolean>(
    initialSource?.isActive ?? true,
  );
  const [notes, setNotes] = useState(initialSource?.notes ?? "");
  const [validationError, setValidationError] = useState<string | null>(null);

  if (!open) return null;

  const isEdit = Boolean(initialSource);

  async function handleSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setValidationError(null);
    const trimmedName = name.trim();
    if (!trimmedName) {
      setValidationError("Tên nguồn hàng không được để trống.");
      return;
    }
    if (trustScore < 1 || trustScore > 5) {
      setValidationError("Độ tin cậy phải từ 1 đến 5.");
      return;
    }
    await onSubmit({
      name: trimmedName,
      sourceType,
      trustScore,
      isActive,
      notes: notes.trim(),
    });
  }

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-[100] flex justify-end bg-slate-900/50 overscroll-contain">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEdit ? "Chỉnh sửa nguồn hàng" : "Thêm nguồn hàng mới"}
        className="flex h-full w-full max-w-lg flex-col bg-surface shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
          <h2 className="text-base font-semibold text-text-primary">
            {isEdit ? "Chỉnh sửa Source Profile" : "Thêm Source Profile mới"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded p-1 text-text-muted hover:bg-subtle hover:text-text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex flex-1 flex-col justify-between overflow-y-auto"
        >
          <div className="space-y-4 p-5">
            {(validationError || error) && (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              >
                {validationError ?? error}
              </div>
            )}

            <div>
              <label
                htmlFor="source-name"
                className="block text-sm font-medium text-text-primary"
              >
                Tên nguồn hàng <span className="text-red-600">*</span>
              </label>
              <input
                id="source-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={submitting}
                placeholder="Ví dụ: Môi giới Anh Tuấn Q7, BatDongSan.com.vn..."
                className="mt-1 w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="source-type"
                  className="block text-sm font-medium text-text-primary"
                >
                  Phân loại nguồn
                </label>
                <select
                  id="source-type"
                  value={sourceType}
                  onChange={(e) => setSourceType(e.target.value as SourceType)}
                  disabled={submitting}
                  className="mt-1 w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm focus:border-accent focus:outline-none"
                >
                  {SOURCE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {SOURCE_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="source-trust"
                  className="block text-sm font-medium text-text-primary"
                >
                  Độ tin cậy (1–5)
                </label>
                <select
                  id="source-trust"
                  value={trustScore}
                  onChange={(e) => setTrustScore(Number(e.target.value))}
                  disabled={submitting}
                  className="mt-1 w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm focus:border-accent focus:outline-none"
                >
                  {[1, 2, 3, 4, 5].map((score) => (
                    <option key={score} value={score}>
                      {score} / 5
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                id="source-active"
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                disabled={submitting}
                className="h-4 w-4 rounded border-border-strong text-accent"
              />
              <label
                htmlFor="source-active"
                className="text-sm text-text-primary"
              >
                Nguồn đang hoạt động
              </label>
            </div>

            <div>
              <label
                htmlFor="source-notes"
                className="block text-sm font-medium text-text-primary"
              >
                Ghi chú
              </label>
              <textarea
                id="source-notes"
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                disabled={submitting}
                placeholder="Thông tin liên hệ, khu vực thế mạnh hoặc lưu ý khi thu thập..."
                className="mt-1 w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm focus:border-accent focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border-subtle px-5 py-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-md border border-border-strong px-4 py-2 text-sm font-medium text-text-primary hover:bg-subtle"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-50"
            >
              {submitting
                ? "Đang lưu..."
                : isEdit
                  ? "Lưu thay đổi"
                  : "Tạo nguồn hàng"}
            </button>
          </div>
        </form>
      </div>
    </div>
    </ModalPortal>
  );
}
