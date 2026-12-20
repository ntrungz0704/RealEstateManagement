import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ALLOWED_DEAL_TRANSITIONS,
  DEAL_FAILURE_REASON_LABELS,
  DEAL_STATUS_LABELS,
  getDealDetailApi,
  softDeleteDealApi,
  transitionDealStatusApi,
  type DealFailureReason,
  type DealStatus,
} from "./deal.api";

export function DealDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [pendingTarget, setPendingTarget] = useState<DealStatus | null>(null);
  const [failureReason, setFailureReason] =
    useState<DealFailureReason>("PRICE_MISMATCH");
  const [failureNote, setFailureNote] = useState("");
  const [changeReason, setChangeReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const detailQuery = useQuery({
    queryKey: ["deal", id],
    queryFn: () => getDealDetailApi(id),
    enabled: Boolean(id),
  });

  const transitionMutation = useMutation({
    mutationFn: (payload: Parameters<typeof transitionDealStatusApi>[1]) =>
      transitionDealStatusApi(id, payload),
    onSuccess: () => {
      setPendingTarget(null);
      setFailureNote("");
      setChangeReason("");
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ["deal", id] });
      void queryClient.invalidateQueries({ queryKey: ["deals"] });
    },
    onError: (err: Error) => {
      setActionError(err.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => softDeleteDealApi(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["deals"] });
      navigate("/deals");
    },
    onError: (err: Error) => {
      setActionError(err.message);
    },
  });

  if (detailQuery.isLoading) {
    return (
      <div className="rounded-lg border border-border bg-white p-6 text-sm text-text-muted">
        Đang tải chi tiết giao dịch...
      </div>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <div className="space-y-3">
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          Không tìm thấy giao dịch hoặc đã xảy ra lỗi.
        </div>
        <Link to="/deals" className="text-sm text-blue-600 underline">
          ← Quay lại danh sách giao dịch
        </Link>
      </div>
    );
  }

  const { deal, history, viewings } = detailQuery.data;
  const allowedNext = ALLOWED_DEAL_TRANSITIONS[deal.status] ?? [];
  const isReopenTarget =
    (deal.status === "LOST" || deal.status === "CANCELLED") &&
    pendingTarget === "NEGOTIATING";
  const isFailureTarget =
    pendingTarget === "LOST" || pendingTarget === "CANCELLED";

  function handleConfirmTransition() {
    if (!pendingTarget) return;
    if (isReopenTarget && !changeReason.trim()) {
      setActionError("Bắt buộc nhập lý do mở lại giao dịch.");
      return;
    }
    transitionMutation.mutate({
      status: pendingTarget,
      failureReason: isFailureTarget ? failureReason : undefined,
      failureNote: isFailureTarget ? failureNote.trim() || null : undefined,
      changeReason: changeReason.trim() || null,
    });
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/deals" className="text-xs text-blue-600 hover:underline">
            ← Quay lại danh sách Giao dịch
          </Link>
          <h1 className="mt-1 text-xl font-semibold">
            {deal.code} — {DEAL_STATUS_LABELS[deal.status]}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setConfirmDelete(true)}
          className="min-h-[36px] rounded-md border border-red-300 px-3 py-1.5 text-sm text-red-700 hover:bg-red-50"
        >
          Lưu trữ (Xóa mềm)
        </button>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {actionError}
        </div>
      )}

      {confirmDelete && (
        <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm">
          <p className="font-medium text-red-900">
            Xác nhận lưu trữ (xóa mềm) giao dịch {deal.code}?
          </p>
          <p className="mt-1 text-red-800">
            Giao dịch sẽ được ẩn khỏi danh sách đang hoạt động; lịch sử giao
            dịch vẫn được bảo toàn.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate()}
              className="min-h-[34px] rounded-md bg-red-600 px-3 py-1.5 text-white disabled:opacity-50"
            >
              Xác nhận lưu trữ
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="min-h-[34px] rounded-md border border-border bg-white px-3 py-1.5"
            >
              Hủy
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 rounded-lg border border-border bg-white p-5 md:grid-cols-2">
        <div>
          <p className="text-xs text-text-muted">Bất động sản (Cố định)</p>
          <Link
            to={`/properties/${deal.propertyId}`}
            className="text-sm font-medium text-blue-600 hover:underline"
          >
            {deal.propertyId}
          </Link>
        </div>
        <div>
          <p className="text-xs text-text-muted">Khách hàng chính (Cố định)</p>
          <p className="text-sm font-medium">{deal.primaryCustomerId}</p>
        </div>
        <div>
          <p className="text-xs text-text-muted">Giá thỏa thuận</p>
          <p className="text-sm font-medium">
            {deal.agreedPriceVnd !== null
              ? `${deal.agreedPriceVnd.toLocaleString("vi-VN")} đ`
              : "—"}
          </p>
        </div>
        <div>
          <p className="text-xs text-text-muted">Tiền cọc (Tham chiếu)</p>
          <p className="text-sm font-medium">
            {deal.depositAmountVnd !== null
              ? `${deal.depositAmountVnd.toLocaleString("vi-VN")} đ`
              : "—"}
          </p>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-white p-5 space-y-3">
        <h2 className="text-base font-semibold">Chuyển trạng thái giao dịch</h2>
        {allowedNext.length === 0 ? (
          <p className="text-sm text-text-muted">
            Giao dịch đã ở trạng thái kết thúc (Hoàn tất) và không thể chuyển
            đổi hoặc mở lại.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {allowedNext.map((st) => (
              <button
                key={st}
                type="button"
                disabled={transitionMutation.isPending}
                onClick={() => {
                  setPendingTarget(st);
                  setActionError(null);
                }}
                className="min-h-[36px] rounded-md border border-border px-3 py-1.5 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
              >
                Chuyển sang: {DEAL_STATUS_LABELS[st]}
              </button>
            ))}
          </div>
        )}

        {pendingTarget && (
          <div className="mt-3 space-y-3 rounded-md border border-blue-200 bg-blue-50 p-4">
            <p className="text-sm font-medium">
              Xác nhận chuyển sang:{" "}
              <strong>{DEAL_STATUS_LABELS[pendingTarget]}</strong>
            </p>
            {isFailureTarget && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Lý do thất bại / hủy *
                  </label>
                  <select
                    value={failureReason}
                    onChange={(e) =>
                      setFailureReason(e.target.value as DealFailureReason)
                    }
                    className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm"
                  >
                    {(
                      Object.keys(
                        DEAL_FAILURE_REASON_LABELS,
                      ) as DealFailureReason[]
                    ).map((r) => (
                      <option key={r} value={r}>
                        {DEAL_FAILURE_REASON_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Ghi chú bổ sung (tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={failureNote}
                    onChange={(e) => setFailureNote(e.target.value)}
                    className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm"
                  />
                </div>
              </>
            )}
            {!isFailureTarget && (
              <div>
                <label className="mb-1 block text-xs font-medium">
                  {isReopenTarget
                    ? "Lý do mở lại giao dịch *"
                    : "Ghi chú chuyển trạng thái (tùy chọn)"}
                </label>
                <input
                  type="text"
                  value={changeReason}
                  onChange={(e) => setChangeReason(e.target.value)}
                  className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm"
                />
              </div>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={transitionMutation.isPending}
                onClick={handleConfirmTransition}
                className="min-h-[34px] rounded-md bg-blue-600 px-3 py-1.5 text-sm text-white disabled:opacity-50"
              >
                {transitionMutation.isPending ? "Đang lưu..." : "Xác nhận"}
              </button>
              <button
                type="button"
                onClick={() => setPendingTarget(null)}
                className="min-h-[34px] rounded-md border border-border bg-white px-3 py-1.5 text-sm"
              >
                Hủy
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="rounded-lg border border-border bg-white p-5">
        <h2 className="mb-3 text-base font-semibold">
          Lịch sử giao dịch (Chỉ đọc — {history.length})
        </h2>
        <ul className="space-y-2 text-sm">
          {history.map((h) => (
            <li
              key={h.id}
              className="rounded-md border border-border bg-slate-50 p-3"
            >
              <div className="flex flex-wrap justify-between gap-2">
                <span className="font-medium">
                  {h.fieldName}: {h.oldValue ?? "—"} → {h.newValue ?? "—"}
                </span>
                <span className="text-xs text-text-muted">
                  {new Date(h.changedAt).toLocaleString("vi-VN")}
                </span>
              </div>
              {h.changeReason && (
                <p className="mt-1 text-xs text-text-muted">
                  Lý do: {h.changeReason}
                </p>
              )}
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-lg border border-border bg-white p-5">
        <h2 className="mb-2 text-base font-semibold">
          Lượt xem BĐS liên kết ({viewings.length})
        </h2>
        {viewings.length === 0 ? (
          <p className="text-sm text-text-muted">
            Chưa có lượt xem thực tế nào gắn với giao dịch này.
          </p>
        ) : (
          <ul className="space-y-2 text-sm">
            {viewings.map((v) => (
              <li
                key={v.id}
                className="flex justify-between rounded-md border border-border p-2.5"
              >
                <span>{v.outcome}</span>
                <span className="text-xs text-text-muted">
                  {new Date(v.viewedAt).toLocaleString("vi-VN")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
