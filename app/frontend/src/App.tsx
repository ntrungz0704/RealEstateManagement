import { useEffect, useState } from "react";
import { fetchHealth, type HealthResponse } from "./shared/api";
import { cn } from "./lib/utils";

export function App() {
  const [health, setHealth] = useState<HealthResponse["data"] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchHealth()
      .then((res) => {
        if (active) {
          setHealth(res.data);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Không thể kết nối backend cục bộ.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="min-h-screen bg-canvas p-8 text-text-primary">
      <div className="mx-auto max-w-2xl rounded-lg border border-border-subtle bg-surface p-6 shadow-sm">
        <p className="text-xs font-medium uppercase tracking-wider text-text-muted">
          Wave 0 — Project Scaffolding
        </p>
        <h1 className="mt-1 text-xl font-semibold">
          Real Estate CRM &amp; Property Source Management
        </h1>
        <p className="mt-2 text-sm text-text-secondary">
          Nền tảng kỹ thuật Local-first (React + Fastify + SQLite WAL/FTS5 +
          Drizzle ORM). Chưa triển khai tính năng nghiệp vụ Wave 1.
        </p>

        <section className="mt-6 rounded-md border border-border-subtle bg-subtle p-4">
          <h2 className="text-sm font-semibold">
            Trạng thái kết nối Backend cục bộ
          </h2>
          {loading && (
            <p className="mt-2 text-sm text-text-muted">
              Đang kiểm tra kết nối...
            </p>
          )}
          {!loading && error && (
            <p className="mt-2 text-sm text-red-700" role="alert">
              {error}
            </p>
          )}
          {!loading && health && (
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm tabular-nums">
              <dt className="text-text-secondary">Trạng thái dịch vụ:</dt>
              <dd
                className={cn(
                  "font-medium",
                  health.status === "ok" ? "text-green-700" : "text-amber-700",
                )}
              >
                {health.status.toUpperCase()}
              </dd>
              <dt className="text-text-secondary">SQLite Journal Mode:</dt>
              <dd className="font-medium">{health.database.journalMode}</dd>
              <dt className="text-text-secondary">SQLite Foreign Keys:</dt>
              <dd className="font-medium">
                {health.database.foreignKeys === 1 ? "ON" : "OFF"}
              </dd>
              <dt className="text-text-secondary">SQLite FTS5:</dt>
              <dd className="font-medium">
                {health.database.fts5Supported ? "Hỗ trợ" : "Không"}
              </dd>
            </dl>
          )}
        </section>
      </div>
    </main>
  );
}
