import { Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { ModalPortal } from "./ModalPortal";
import { vi } from "../shared/i18n/vi";

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  onUnauthorized: () => void;
}

interface SearchApiResponse {
  data: {
    query: string;
    properties: unknown[];
    customers: unknown[];
    sources: unknown[];
  };
}

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "";

export function GlobalSearchModal({
  open,
  onClose,
  onUnauthorized,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSearched, setLastSearched] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent): void {
      if (e.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setLastSearched(null);
      setError(null);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `${API_BASE}/api/v1/search?q=${encodeURIComponent(trimmed)}`,
          {
            credentials: "include",
          },
        );
        if (res.status === 401) {
          onUnauthorized();
          return;
        }
        if (!res.ok) {
          throw new Error(`Lỗi tìm kiếm (HTTP ${res.status})`);
        }
        const payload = (await res.json()) as SearchApiResponse;
        setLastSearched(payload.data.query);
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : "Không thể thực hiện tìm kiếm.",
        );
      } finally {
        setLoading(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [open, query, onUnauthorized]);

  if (!open) return null;

  return (
    <ModalPortal open={open}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={vi.searchModal.title}
        className="fixed inset-0 z-[100] flex items-start justify-center bg-slate-900/45 p-4 pt-20 overscroll-contain"
      >
      <div className="w-full max-w-lg rounded-xl border border-border-subtle bg-surface shadow-xl">
        <div className="flex items-center gap-2 border-b border-border-subtle px-4 py-3">
          <Search className="h-4 w-4 text-text-muted" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={vi.searchModal.placeholder}
            aria-label={vi.searchModal.title}
            className="w-full bg-transparent text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={vi.searchModal.close}
            className="rounded p-1 text-text-muted hover:bg-subtle hover:text-text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 text-center">
          {loading && (
            <p className="text-xs text-text-muted">
              {vi.searchModal.searching}
            </p>
          )}
          {error && (
            <p role="alert" className="text-xs text-red-700">
              {error}
            </p>
          )}
          {!loading && !error && (
            <div>
              <p className="text-sm font-medium text-text-primary">
                {vi.searchModal.emptyTitle}
              </p>
              <p className="mt-1 text-xs text-text-secondary">
                {vi.searchModal.emptyDescription}
              </p>
              {lastSearched && (
                <p className="mt-2 text-[11px] text-text-muted">
                  Từ khóa đã kiểm tra: &ldquo;{lastSearched}&rdquo; (0 kết quả).
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}
