export const SOURCE_TYPES = [
  "MANUAL",
  "EXCEL_CSV",
  "WEBSITE",
  "API",
  "BROKER",
] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export const SOURCE_TYPE_LABELS: Record<SourceType, string> = {
  MANUAL: "Nhập thủ công",
  EXCEL_CSV: "Excel / CSV",
  WEBSITE: "Website công khai",
  API: "Public API",
  BROKER: "Môi giới / Cá nhân",
};

export interface PropertySource {
  id: string;
  name: string;
  sourceType: SourceType;
  trustScore: number;
  isActive: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface CreateSourcePayload {
  name: string;
  sourceType: SourceType;
  trustScore: number;
  isActive: boolean;
  notes: string;
}

export type UpdateSourcePayload = Partial<CreateSourcePayload>;

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "";

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const hasBody = init?.body !== undefined && !(init.body instanceof FormData);
  const res = await fetch(`${API_BASE}${url}`, {
    ...init,
    credentials: "include",
    headers: {
      ...(hasBody ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });

  if (res.status === 401) {
    throw new Error("UNAUTHORIZED");
  }

  const payload = (await res.json()) as {
    data?: T;
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new Error(
      payload.error?.message ?? `Lỗi yêu cầu (HTTP ${res.status})`,
    );
  }
  return payload.data as T;
}

export function listSources(): Promise<PropertySource[]> {
  return requestJson<PropertySource[]>("/api/v1/sources");
}

export function getSourceById(id: string): Promise<PropertySource> {
  return requestJson<PropertySource>(
    `/api/v1/sources/${encodeURIComponent(id)}`,
  );
}

export function createSource(
  payload: CreateSourcePayload,
): Promise<PropertySource> {
  return requestJson<PropertySource>("/api/v1/sources", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateSource(
  id: string,
  payload: UpdateSourcePayload,
): Promise<PropertySource> {
  return requestJson<PropertySource>(
    `/api/v1/sources/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}

export function deleteSource(
  id: string,
): Promise<{ id: string; deletedAt: string }> {
  return requestJson<{ id: string; deletedAt: string }>(
    `/api/v1/sources/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
    },
  );
}
