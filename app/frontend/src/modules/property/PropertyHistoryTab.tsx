import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { History, RefreshCw } from "lucide-react";
import {
  AVAILABILITY_STATUS_LABELS,
  PropertyApiError,
  TRANSACTION_TYPE_LABELS,
  VERIFICATION_GROUP_LABELS,
  VERIFICATION_STATUS_LABELS,
  formatVnd,
  listPropertyHistory,
  type AvailabilityStatus,
  type PropertyHistoryListResponse,
  type TransactionType,
  type VerificationGroup,
  type VerificationStatus,
} from "./property.api";

interface PropertyHistoryTabProps {
  propertyId: string;
  onSessionExpired: () => void;
}

const FIELD_LABELS: Record<string, string> = {
  PropertyCreated: "Khởi tạo hồ sơ BĐS",
  Title: "Tiêu đề",
  TransactionType: "Loại giao dịch",
  PropertyTypeCode: "Loại hình BĐS",
  PriceVnd: "Giá (VND)",
  AreaSqm: "Diện tích (m²)",
  AvailabilityStatus: "Trạng thái khả dụng",
  VerificationStatus: "Trạng thái xác minh tổng thể",
  SourceId: "Nguồn hàng",
  Notes: "Ghi chú",
  Location: "Địa chỉ",
  CustomFields: "Thông số bổ sung",
  MediaAdded: "Thêm tệp phương tiện",
  MediaRemoved: "Xóa tệp phương tiện",
};

function getFieldLabel(fieldName: string): string {
  if (fieldName.startsWith("VerificationGroup:")) {
    const group = fieldName.slice(
      "VerificationGroup:".length,
    ) as VerificationGroup;
    const groupLabel = VERIFICATION_GROUP_LABELS[group] ?? group;
    return `Xác minh: ${groupLabel}`;
  }
  return FIELD_LABELS[fieldName] ?? fieldName;
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("vi-VN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatHistoryValue(fieldName: string, raw: string | null): string {
  if (raw === null || raw === "") {
    return "Chưa có dữ liệu";
  }

  if (fieldName === "TransactionType") {
    return TRANSACTION_TYPE_LABELS[raw as TransactionType] ?? raw;
  }
  if (fieldName === "AvailabilityStatus") {
    return AVAILABILITY_STATUS_LABELS[raw as AvailabilityStatus] ?? raw;
  }
  if (fieldName === "VerificationStatus") {
    return VERIFICATION_STATUS_LABELS[raw as VerificationStatus] ?? raw;
  }
  if (fieldName === "PriceVnd") {
    const num = Number(raw);
    return Number.isFinite(num) ? formatVnd(num) : raw;
  }
  if (fieldName === "AreaSqm") {
    return `${raw} m²`;
  }

  if (raw.startsWith("{") || raw.startsWith("[")) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (
        fieldName === "PropertyCreated" &&
        parsed &&
        typeof parsed === "object"
      ) {
        const obj = parsed as Record<string, unknown>;
        return `${String(obj.code ?? "")} — ${String(obj.title ?? "")}`;
      }
      if (
        (fieldName === "MediaAdded" || fieldName === "MediaRemoved") &&
        parsed &&
        typeof parsed === "object"
      ) {
        const obj = parsed as Record<string, unknown>;
        const typeLabel = obj.mediaType === "DOCUMENT" ? "PDF" : "Ảnh";
        return `${typeLabel}: ${String(obj.fileName ?? "")}`;
      }
      if (
        fieldName.startsWith("VerificationGroup:") &&
        parsed &&
        typeof parsed === "object"
      ) {
        const obj = parsed as {
          status?: string;
          note?: string;
          reverify?: boolean;
        };
        const statusLabel =
          VERIFICATION_STATUS_LABELS[obj.status as VerificationStatus] ??
          obj.status ??
          "";
        const parts = [statusLabel];
        if (obj.reverify) parts.push("Xác minh lại");
        if (obj.note) parts.push(`Ghi chú: ${obj.note}`);
        return parts.join(" • ");
      }
      if (fieldName === "Location" && parsed && typeof parsed === "object") {
        const obj = parsed as Record<string, unknown>;
        const parts = [obj.fullAddress, obj.district, obj.province].filter(
          (v) => typeof v === "string" && v.trim() !== "",
        );
        return parts.length > 0 ? parts.join(", ") : "Chưa có dữ liệu";
      }
      if (fieldName === "CustomFields" && Array.isArray(parsed)) {
        return parsed
          .map(
            (item: { fieldKey?: string; fieldValue?: string | null }) =>
              `${item.fieldKey ?? ""}: ${item.fieldValue ?? "—"}`,
          )
          .join(", ");
      }
    } catch {
      // Fallback to raw string
    }
  }

  return raw;
}

export function PropertyHistoryTab({
  propertyId,
  onSessionExpired,
}: PropertyHistoryTabProps) {
  const [page, setPage] = useState(1);

  const historyQuery = useQuery<PropertyHistoryListResponse>({
    queryKey: ["property-history", propertyId, page],
    queryFn: () => listPropertyHistory(propertyId, page, 20),
  });

  useEffect(() => {
    if (historyQuery.error) {
      const err = historyQuery.error;
      if (
        (err instanceof PropertyApiError && err.status === 401) ||
        (err instanceof Error &&
          (err.message.includes("401") ||
            err.message.toLowerCase().includes("phiên")))
      ) {
        onSessionExpired();
      }
    }
  }, [historyQuery.error, onSessionExpired]);

  if (historyQuery.isLoading) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Đang tải lịch sử thay đổi...
      </div>
    );
  }

  if (historyQuery.isError) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        <span>
          {historyQuery.error instanceof Error
            ? historyQuery.error.message
            : "Không thể tải lịch sử thay đổi."}
        </span>
        <button
          type="button"
          onClick={() => void historyQuery.refetch()}
          className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Thử lại
        </button>
      </div>
    );
  }

  const items = historyQuery.data?.items ?? [];
  const pagination = historyQuery.data?.pagination;

  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center">
        <History className="mx-auto h-8 w-8 text-slate-400" />
        <h3 className="mt-2 text-sm font-semibold text-slate-900">
          Chưa có lịch sử thay đổi
        </h3>
        <p className="mt-1 text-sm text-slate-500">
          Các thay đổi quan trọng về thông tin, trạng thái, xác minh và tài liệu
          sẽ được ghi nhận tại đây.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
        {items.map((item) => (
          <div key={item.id} className="p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-900">
                {getFieldLabel(item.fieldName)}
              </span>
              <span className="text-xs text-slate-500">
                {formatDateTime(item.changedAt)}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
              <div className="rounded bg-slate-50 p-2">
                <span className="block font-medium text-slate-500">
                  Giá trị cũ
                </span>
                <span className="mt-0.5 block text-slate-700">
                  {formatHistoryValue(item.fieldName, item.oldValue)}
                </span>
              </div>
              <div className="rounded bg-emerald-50/60 p-2">
                <span className="block font-medium text-emerald-700">
                  Giá trị mới
                </span>
                <span className="mt-0.5 block text-slate-900">
                  {formatHistoryValue(item.fieldName, item.newValue)}
                </span>
              </div>
            </div>

            {item.changeReason && (
              <p className="text-xs text-slate-600">
                <span className="font-medium">Lý do:</span> {item.changeReason}
              </p>
            )}
          </div>
        ))}
      </div>

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
          <span>
            Trang {pagination.page} / {pagination.totalPages} (
            {pagination.total} bản ghi)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
            >
              Trước
            </button>
            <button
              type="button"
              disabled={page >= pagination.totalPages}
              onClick={() =>
                setPage((p) => Math.min(pagination.totalPages, p + 1))
              }
              className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
            >
              Sau
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
