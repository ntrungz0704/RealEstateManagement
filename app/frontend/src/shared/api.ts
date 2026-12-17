export interface HealthResponse {
  data: {
    status: "ok" | "degraded";
    service: string;
    wave: string;
    timestamp: string;
    database: {
      ok: boolean;
      journalMode: string;
      foreignKeys: number;
      fts5Supported: boolean;
    };
  };
}

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "";

export async function fetchHealth(): Promise<HealthResponse> {
  const response = await fetch(`${API_BASE}/api/v1/health`, {
    credentials: "include",
  });
  if (!response.ok) {
    throw new Error(`Lỗi kết nối máy chủ cục bộ (HTTP ${response.status})`);
  }
  return (await response.json()) as HealthResponse;
}
