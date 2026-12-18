import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, Check, Sparkles, X } from "lucide-react";
import {
  PropertyApiError,
  parseNaturalLanguageSearch,
  type NaturalLanguageParseResult,
  type PropertySearchFilters,
  type RecognizedTerm,
} from "./property.api";

interface NaturalLanguageSearchBarProps {
  onConfirmSearch: (
    filters: Partial<PropertySearchFilters>,
    ftsQuery?: string,
  ) => void;
  onSessionExpired: () => void;
}

export function NaturalLanguageSearchBar({
  onConfirmSearch,
  onSessionExpired,
}: NaturalLanguageSearchBarProps) {
  const [queryInput, setQueryInput] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [parseResult, setParseResult] =
    useState<NaturalLanguageParseResult | null>(null);
  const [draftFilters, setDraftFilters] = useState<
    Partial<PropertySearchFilters>
  >({});
  const [draftTerms, setDraftTerms] = useState<RecognizedTerm[]>([]);
  const [useFtsFallback, setUseFtsFallback] = useState(false);

  const requestSeqRef = useRef(0);

  const parseMutation = useMutation({
    mutationFn: async (q: string) => parseNaturalLanguageSearch(q),
    onSuccess: (result) => {
      setValidationError(null);
      setParseResult(result);
      setDraftFilters({ ...result.filters });
      setDraftTerms([...result.recognizedTerms]);
      const isFallback = result.status === "FALLBACK";
      setUseFtsFallback(isFallback);
      onConfirmSearch(
        result.filters,
        isFallback ? result.originalQuery : undefined,
      );
    },
    onError: (err) => {
      if (
        (err instanceof PropertyApiError && err.status === 401) ||
        (err instanceof Error &&
          (err.message.includes("401") ||
            err.message.toLowerCase().includes("phiên")))
      ) {
        onSessionExpired();
        return;
      }
      setValidationError(
        err instanceof Error ? err.message : "Phân tích câu tìm kiếm thất bại.",
      );
    },
  });

  useEffect(() => {
    const trimmed = queryInput.trim();
    if (!trimmed) {
      setParseResult(null);
      setDraftTerms([]);
      setDraftFilters({});
      return;
    }
    const timer = window.setTimeout(() => {
      requestSeqRef.current += 1;
      parseMutation.mutate(trimmed);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [queryInput]);

  const handleParseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = queryInput.trim();
    if (!trimmed) {
      setValidationError("Vui lòng nhập câu tìm kiếm tiếng Việt.");
      return;
    }
    if (parseMutation.isPending) {
      return;
    }
    setValidationError(null);
    requestSeqRef.current += 1;
    parseMutation.mutate(trimmed);
  };

  const handleRemoveDraftTerm = (filterKey: keyof PropertySearchFilters) => {
    setDraftTerms((prev) => prev.filter((t) => t.filterKey !== filterKey));
    setDraftFilters((prev) => {
      const next = { ...prev };
      delete next[filterKey];
      onConfirmSearch(
        next,
        useFtsFallback ? parseResult?.originalQuery : undefined,
      );
      return next;
    });
  };

  const handleClearParse = () => {
    setQueryInput("");
    setValidationError(null);
    setParseResult(null);
    setDraftFilters({});
    setDraftTerms([]);
    setUseFtsFallback(false);
  };

  const handleConfirm = () => {
    if (!parseResult) return;
    onConfirmSearch(
      draftFilters,
      useFtsFallback
        ? (parseResult.ftsQuery ?? parseResult.originalQuery)
        : undefined,
    );
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
        <Sparkles className="h-3.5 w-3.5 text-slate-700" />
        Tìm kiếm ngôn ngữ tự nhiên (Tiếng Việt)
      </div>

      <form onSubmit={handleParseSubmit} className="flex flex-wrap gap-2">
        <input
          type="text"
          aria-label="Tìm kiếm ngôn ngữ tự nhiên"
          value={queryInput}
          onChange={(e) => {
            setQueryInput(e.target.value);
            if (validationError) setValidationError(null);
          }}
          placeholder="Ví dụ: nhà phố quận 7 dưới 8 tỷ đã xác minh"
          className="flex-1 min-w-[240px] rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
        />
        <button
          type="submit"
          disabled={parseMutation.isPending}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {parseMutation.isPending ? "Đang phân tích..." : "Phân tích"}
        </button>
      </form>

      {validationError && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
        >
          {validationError}
        </div>
      )}

      {parseResult && (
        <div
          data-testid="nl-review-panel"
          className="rounded-md border border-slate-200 bg-white p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-600">
              Câu gốc:{" "}
              <span className="font-semibold text-slate-900">
                "{parseResult.originalQuery}"
              </span>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              {parseResult.status === "FALLBACK"
                ? "Tìm kiếm toàn văn (FTS5)"
                : parseResult.status === "AMBIGUOUS"
                  ? "Cần làm rõ tiêu chí"
                  : parseResult.status === "PARTIAL"
                    ? "Nhận diện một phần"
                    : "Đã nhận diện tiêu chí"}
            </span>
          </div>

          {parseResult.status === "FALLBACK" && (
            <div className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800">
              Không nhận diện được tiêu chí cấu trúc rõ ràng. Hệ thống sẽ sử
              dụng tìm kiếm toàn văn (SQLite FTS5) hoặc bạn có thể thêm bộ lọc
              thủ công bên dưới.
            </div>
          )}

          {parseResult.warnings.length > 0 && (
            <div className="space-y-1">
              {parseResult.warnings.map((w, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800"
                >
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {draftTerms.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-slate-600">
                Tiêu chí đã nhận diện (có thể gỡ trước khi xác nhận):
              </p>
              <div className="flex flex-wrap gap-2">
                {draftTerms.map((term) => (
                  <span
                    key={`${term.filterKey}-${term.parsedValue}`}
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-medium text-emerald-800"
                  >
                    {term.displayLabel}
                    <button
                      type="button"
                      aria-label={`Gỡ tiêu chí ${term.displayLabel}`}
                      onClick={() => handleRemoveDraftTerm(term.filterKey)}
                      className="rounded-full p-0.5 hover:bg-emerald-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          {parseResult.unrecognizedTerms.length > 0 && (
            <p className="text-xs text-slate-500">
              Cụm từ chưa nhận diện thành bộ lọc:{" "}
              <span className="font-medium text-slate-700">
                {parseResult.unrecognizedTerms.join(", ")}
              </span>
            </p>
          )}

          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={handleClearParse}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Hủy phân tích
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
            >
              <Check className="h-3.5 w-3.5" />
              Xác nhận & Tìm kiếm
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
