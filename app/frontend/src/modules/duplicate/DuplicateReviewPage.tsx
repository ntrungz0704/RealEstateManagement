import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { PageContainer } from "../../components/layout/PageContainer";
import { PageHeader } from "../../components/layout/PageHeader";

interface DuplicateCandidate {
  id: string;
  sourcePropertyId: string | null;
  targetPropertyId: string;
  score: number;
  tier: string;
  signalsJson: string;
  status: string;
  reason: string | null;
  createdAt: string;
}

interface MergeHistoryItem {
  id: string;
  sourcePropertyId: string | null;
  targetPropertyId: string;
  status: string;
  mergedAt: string;
  undoneAt: string | null;
  undoReason: string | null;
}

export function DuplicateReviewPage() {
  const queryClient = useQueryClient();

  const { data: candData, isLoading: loadingCands } = useQuery<{
    items: DuplicateCandidate[];
  }>({
    queryKey: ["duplicates", "candidates"],
    queryFn: async () => {
      const res = await fetch(
        "/api/v1/duplicates/candidates?status=PENDING_REVIEW",
        { credentials: "include" },
      );
      if (!res.ok)
        throw new Error("Không thể tải danh sách nghi vấn trùng lặp");
      return res.json();
    },
  });

  const { data: histData, isLoading: loadingHist } = useQuery<{
    items: MergeHistoryItem[];
  }>({
    queryKey: ["duplicates", "history"],
    queryFn: async () => {
      const res = await fetch("/api/v1/duplicates/history", {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Không thể tải lịch sử gộp trùng lặp");
      return res.json();
    },
  });

  const mergeMutation = useMutation({
    mutationFn: async (c: DuplicateCandidate) => {
      const res = await fetch("/api/v1/duplicates/merge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          candidateId: c.id,
          sourcePropertyId: c.sourcePropertyId,
          targetPropertyId: c.targetPropertyId,
        }),
      });
      if (!res.ok) throw new Error("Không thể gộp bản ghi trùng lặp");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["duplicates"] });
    },
  });

  const dismissMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/v1/duplicates/candidates/${id}/dismiss`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Không thể bỏ qua nghi vấn");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["duplicates"] });
    },
  });

  const undoMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/v1/duplicates/history/${id}/undo`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          reason: "Hoàn tác từ giao diện quản lý trùng lặp",
        }),
      });
      if (!res.ok) throw new Error("Không thể hoàn tác gộp trùng lặp");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["duplicates"] });
    },
  });

  const candidates = candData?.items ?? [];
  const history = histData?.items ?? [];

  return (
    <PageContainer>
      <PageHeader
        title="Kiểm tra & Gộp trùng lặp"
        description="Xem xét các bất động sản nghi vấn trùng lặp (MEDIUM) và hoàn tác các lần gộp gần đây."
      />

      <div className="space-y-8">
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            Nghi vấn chờ duyệt ({candidates.length})
          </h2>
          {loadingCands ? (
            <p className="text-sm text-slate-500">Đang tải...</p>
          ) : candidates.length === 0 ? (
            <p className="text-sm text-slate-500">
              Không có bản ghi nghi vấn trùng lặp nào đang chờ duyệt.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {candidates.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-4 py-3"
                >
                  <div>
                    <div className="text-sm font-medium text-slate-900">
                      Điểm: {c.score} ({c.tier}) — Đích: {c.targetPropertyId}
                    </div>
                    {c.reason && (
                      <div className="text-xs text-slate-500">{c.reason}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => mergeMutation.mutate(c)}
                      disabled={mergeMutation.isPending}
                      className="rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      Gộp vào BĐS đích
                    </button>
                    <button
                      type="button"
                      onClick={() => dismissMutation.mutate(c.id)}
                      disabled={dismissMutation.isPending}
                      className="rounded border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Không trùng
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            Lịch sử gộp & Hoàn tác
          </h2>
          {loadingHist ? (
            <p className="text-sm text-slate-500">Đang tải...</p>
          ) : history.length === 0 ? (
            <p className="text-sm text-slate-500">
              Chưa có lịch sử gộp trùng lặp.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {history.map((h) => (
                <div
                  key={h.id}
                  className="flex flex-wrap items-center justify-between gap-4 py-3"
                >
                  <div>
                    <div className="text-sm font-medium text-slate-900">
                      Đích: {h.targetPropertyId} — Trạng thái: {h.status}
                    </div>
                    <div className="text-xs text-slate-500">
                      Gộp lúc: {new Date(h.mergedAt).toLocaleString("vi-VN")}
                    </div>
                  </div>
                  {h.status === "MERGED" && (
                    <button
                      type="button"
                      onClick={() => undoMutation.mutate(h.id)}
                      disabled={undoMutation.isPending}
                      className="rounded border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                    >
                      Hoàn tác gộp
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </PageContainer>
  );
}
