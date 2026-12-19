import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageContainer } from "../../components/layout/PageContainer";
import { PageHeader } from "../../components/layout/PageHeader";
import {
  createManualBackup,
  fetchBackups,
  fetchRecoveryStatus,
  getExportBackupUrl,
  importBackupZip,
  prepareBackupRestore,
  type BackupSummary,
} from "./backupApi";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function SettingsPage() {
  const queryClient = useQueryClient();
  const [restoreTarget, setRestoreTarget] = useState<BackupSummary | null>(
    null,
  );
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [restartRequired, setRestartRequired] = useState(false);

  const backupsQuery = useQuery({
    queryKey: ["backups"],
    queryFn: fetchBackups,
  });

  const recoveryQuery = useQuery({
    queryKey: ["recovery-status"],
    queryFn: fetchRecoveryStatus,
  });

  const createMutation = useMutation({
    mutationFn: createManualBackup,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["backups"] });
      setFeedback({ type: "success", text: "Đã tạo bản sao lưu thành công." });
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Không thể tạo bản sao lưu.",
      });
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (id: string) => prepareBackupRestore(id),
    onSuccess: (res) => {
      setRestoreTarget(null);
      if (res.restartRequired) {
        setRestartRequired(true);
      }
      setFeedback({ type: "success", text: res.message });
      void queryClient.invalidateQueries({ queryKey: ["recovery-status"] });
    },
    onError: (err) => {
      setRestoreTarget(null);
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Không thể chuẩn bị khôi phục dữ liệu.",
      });
    },
  });

  const importMutation = useMutation({
    mutationFn: (file: File) => importBackupZip(file),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["backups"] });
      setFeedback({
        type: "success",
        text: "Đã nhập tệp sao lưu thành công (chưa khôi phục tự động).",
      });
    },
    onError: (err) => {
      setFeedback({
        type: "error",
        text:
          err instanceof Error ? err.message : "Không thể nhập tệp sao lưu ZIP.",
      });
    },
  });

  const isRestartNeeded =
    restartRequired || recoveryQuery.data?.status === "RESTART_REQUIRED";
  const isRecoveryFailed = recoveryQuery.data?.status === "FAILED";
  const items = backupsQuery.data ?? [];

  return (
    <PageContainer>
      <PageHeader
        title="Cài đặt — Sao lưu & Khôi phục"
        description="Quản lý bản sao lưu cục bộ (DATA_DIR/backups). Dung lượng lưu trữ có thể tăng theo thời gian."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <label className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              {importMutation.isPending ? "Đang nhập ZIP..." : "Nhập ZIP"}
              <input
                type="file"
                accept=".zip,application/zip"
                className="hidden"
                disabled={importMutation.isPending || isRestartNeeded}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    importMutation.mutate(file);
                    e.target.value = "";
                  }
                }}
              />
            </label>
            <button
              type="button"
              disabled={createMutation.isPending || isRestartNeeded}
              onClick={() => createMutation.mutate()}
              className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {createMutation.isPending
                ? "Đang sao lưu..."
                : "Tạo bản sao lưu ngay"}
            </button>
          </div>
        }
      />

      {isRestartNeeded && (
        <div
          className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"
          role="alert"
        >
          <p className="font-semibold">
            Đã chuẩn bị khôi phục — Cần khởi động lại ứng dụng
          </p>
          <p className="mt-1">
            Vui lòng đóng và khởi động lại ứng dụng/máy chủ để hoàn tất quá
            trình khôi phục dữ liệu. Không thực hiện thao tác dữ liệu trước khi
            khởi động lại.
          </p>
        </div>
      )}

      {isRecoveryFailed && (
        <div
          className="mb-4 rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900"
          role="alert"
        >
          <p className="font-semibold">Khôi phục dữ liệu thất bại</p>
          <p className="mt-1">
            {recoveryQuery.data?.message ??
              "Hệ thống đang ở trạng thái khóa an toàn. Vui lòng kiểm tra nhật ký sao lưu."}
          </p>
        </div>
      )}

      {feedback && (
        <div
          role="alert"
          className={`mb-4 break-words rounded-xl border p-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {backupsQuery.isLoading ? (
        <div
          className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500"
          data-testid="backups-loading"
        >
          Đang tải danh sách bản sao lưu...
        </div>
      ) : backupsQuery.isError ? (
        <div
          className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800"
          role="alert"
        >
          <p className="font-medium">Không thể tải danh sách bản sao lưu.</p>
          <button
            type="button"
            onClick={() => void backupsQuery.refetch()}
            className="mt-3 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-800"
          >
            Thử lại
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-sm font-medium text-slate-800">
            Chưa có bản sao lưu nào.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Nhấn &ldquo;Tạo bản sao lưu ngay&rdquo; để tạo bản sao lưu thủ công
            đầu tiên.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Bản sao lưu</th>
                <th className="px-4 py-3">Loại</th>
                <th className="px-4 py-3">Dung lượng</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{item.id}</div>
                    <div className="text-xs text-slate-500">
                      {new Date(item.createdAt).toLocaleString("vi-VN")} • v
                      {item.schemaVersion}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">
                    {item.kind === "SAFETY" ? "An toàn" : "Thủ công"}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">
                    {formatBytes(item.sizeBytes)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        item.validationStatus === "VALID"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {item.validationStatus === "VALID"
                        ? "Hợp lệ"
                        : item.validationStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      <a
                        href={getExportBackupUrl(item.id)}
                        download={`${item.id}.zip`}
                        className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Tải ZIP
                      </a>
                      <button
                        type="button"
                        disabled={
                          item.validationStatus !== "VALID" ||
                          restoreMutation.isPending ||
                          isRestartNeeded
                        }
                        onClick={() => setRestoreTarget(item)}
                        className="rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                      >
                        Khôi phục
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {restoreTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="restore-dialog-title"
        >
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <h2
              id="restore-dialog-title"
              className="text-base font-semibold text-slate-900"
            >
              Xác nhận khôi phục dữ liệu
            </h2>
            <p className="mt-2 text-sm text-slate-700">
              Khôi phục từ bản sao lưu <strong>{restoreTarget.id}</strong> sẽ
              thay thế toàn bộ dữ liệu hiện tại. Hệ thống sẽ tự động tạo bản
              sao lưu an toàn trước khi chuẩn bị khôi phục, và bạn sẽ cần khởi
              động lại ứng dụng để hoàn tất.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRestoreTarget(null)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={restoreMutation.isPending}
                onClick={() => restoreMutation.mutate(restoreTarget.id)}
                className="rounded-lg bg-rose-600 px-3 py-2 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {restoreMutation.isPending
                  ? "Đang chuẩn bị..."
                  : "Xác nhận khôi phục"}
              </button>
            </div>
          </div>
        </div>
      )}
    </PageContainer>
  );
}