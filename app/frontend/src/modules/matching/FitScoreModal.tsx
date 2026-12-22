import { AlertTriangle, CheckCircle2, HelpCircle, X, XCircle } from "lucide-react";
import { ModalPortal } from "../../components/ModalPortal";
import type { CustomerFitResult } from "./matching.api";

interface FitScoreModalProps {
  result: CustomerFitResult | null;
  customerName: string;
  onClose: () => void;
}

export function FitScoreModal({
  result,
  customerName,
  onClose,
}: FitScoreModalProps) {
  if (!result) return null;

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-4 overscroll-contain"
        role="dialog"
        aria-modal="true"
        aria-label="Chi tiết độ phù hợp với khách hàng"
      >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Độ phù hợp: {result.propertyCode} — {customerName}
            </h2>
            <p className="text-xs text-slate-500">{result.propertyTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div>
              <div className="text-xs font-medium text-slate-500">
                Kết quả đánh giá
              </div>
              <div className="mt-0.5 text-lg font-bold text-slate-900">
                {result.score !== null ? `${result.score}/100` : "Chưa đủ dữ liệu"}{" "}
                <span className="ml-1 text-sm font-semibold text-blue-700">
                  ({result.classificationLabel})
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600">{result.summary}</p>
            </div>
          </div>

          {result.hasHardConflict && result.hardConflicts.length > 0 && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-red-800">
                <AlertTriangle className="h-4 w-4" />
                Xung đột điều kiện bắt buộc ({result.hardConflicts.length})
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-red-700">
                {result.hardConflicts.map((c, idx) => (
                  <li key={idx}>{c}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Chi tiết từng tiêu chí (Tổng trọng số 100%)
            </h3>
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {result.criteria.map((c) => (
                <div
                  key={c.key}
                  className="flex flex-col gap-1 p-3 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                      {c.status === "MATCH" && (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      )}
                      {c.status === "MISMATCH" && (
                        <XCircle className="h-4 w-4 text-red-600" />
                      )}
                      {c.status === "UNKNOWN" && (
                        <HelpCircle className="h-4 w-4 text-amber-500" />
                      )}
                      <span>{c.label}</span>
                      {c.isHardConstraint && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          Điều kiện cứng
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600">{c.reason}</p>
                    <div className="flex flex-wrap gap-3 text-[11px] text-slate-500">
                      <span>
                        Yêu cầu: <strong>{c.customerRequirement ?? "—"}</strong>
                      </span>
                      <span>
                        BĐS: <strong>{c.propertyValue ?? "—"}</strong>
                      </span>
                    </div>
                  </div>
                  <div className="shrink-0 text-right text-xs font-semibold text-slate-700">
                    {c.status === "UNKNOWN"
                      ? `Chưa đủ dữ liệu (${c.weight}%)`
                      : `+${c.earned}/${c.weight} điểm`}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <p className="text-[11px] text-slate-400">
            Điểm phù hợp được tính trực tiếp từ nhu cầu hiện tại của khách hàng và
            dữ liệu BĐS; không phải điểm chất lượng cố định của BĐS.
          </p>
        </div>

        <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}
