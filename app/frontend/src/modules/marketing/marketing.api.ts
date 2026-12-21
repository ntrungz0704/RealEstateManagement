export type MarketingPlatform =
  | "FACEBOOK_GROUPS"
  | "TIKTOK"
  | "ZALO"
  | "CHOTOT"
  | "BATDONGSAN";

export const MARKETING_PLATFORM_LABELS: Record<MarketingPlatform, string> = {
  FACEBOOK_GROUPS: "Facebook Groups",
  TIKTOK: "TikTok (Video Script)",
  ZALO: "Zalo",
  CHOTOT: "Chợ Tốt",
  BATDONGSAN: "Batdongsan.com.vn",
};

export interface MarketingQualityWarning {
  code: string;
  severity: "WARNING" | "INFO";
  message: string;
}

export interface MarketingQualityReport {
  checklistLabel: string;
  passedChecks: number;
  totalChecks: number;
  checklistScore: number;
  warnings: MarketingQualityWarning[];
}

export interface GeneratedMarketingContent {
  platform: MarketingPlatform;
  generatorMode: "DETERMINISTIC_TEMPLATE";
  headline: string;
  body: string;
  caption: string;
  hashtags: string;
  cta: string;
  missingFields: string[];
  unverifiedWarnings: string[];
  quality: MarketingQualityReport;
}

export interface MarketingDraftRecord {
  id: string;
  propertyId: string;
  platform: MarketingPlatform;
  headline: string;
  body: string;
  caption: string | null;
  hashtags: string | null;
  cta: string | null;
  originalGeneratedJson: string | null;
  status: "DRAFT" | "READY" | "ARCHIVED";
  createdAt: string;
  updatedAt: string;
}

export async function generateMarketingContent(
  propertyId: string,
  platform: MarketingPlatform,
  tiktokDurationSec?: 15 | 30 | 60,
): Promise<{ generated: GeneratedMarketingContent }> {
  const res = await fetch(
    `/api/v1/marketing/properties/${encodeURIComponent(propertyId)}/generate`,
    {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ platform, tiktokDurationSec }),
    },
  );
  if (!res.ok) {
    throw new Error(`Không thể tạo nội dung mẫu (HTTP ${res.status}).`);
  }
  const body = (await res.json()) as {
    data: { generated: GeneratedMarketingContent };
  };
  return body.data;
}

export async function listMarketingDrafts(
  propertyId: string,
  platform?: MarketingPlatform,
): Promise<MarketingDraftRecord[]> {
  const qs = platform ? `?platform=${encodeURIComponent(platform)}` : "";
  const res = await fetch(
    `/api/v1/marketing/properties/${encodeURIComponent(propertyId)}/drafts${qs}`,
    { credentials: "include" },
  );
  if (!res.ok) {
    throw new Error(`Không thể tải danh sách bản nháp (HTTP ${res.status}).`);
  }
  const body = (await res.json()) as { data: { items: MarketingDraftRecord[] } };
  return body.data.items;
}

export async function fetchMarketingDraftsSummary(
  propertyIds: string[],
): Promise<Record<string, { count: number; platforms: MarketingPlatform[] }>> {
  if (propertyIds.length === 0) return {};
  const qs = `?propertyIds=${encodeURIComponent(propertyIds.join(","))}`;
  const res = await fetch(`/api/v1/marketing/drafts/summary${qs}`, {
    credentials: "include",
  });
  if (!res.ok) return {};
  const body = (await res.json()) as {
    data: Record<string, { count: number; platforms: MarketingPlatform[] }>;
  };
  return body.data;
}

export async function createMarketingDraft(
  propertyId: string,
  payload: {
    platform: MarketingPlatform;
    headline: string;
    body: string;
    caption?: string | null;
    hashtags?: string | null;
    cta?: string | null;
    originalGeneratedJson?: string | null;
    status?: "DRAFT" | "READY" | "ARCHIVED";
  },
): Promise<{ draft: MarketingDraftRecord; quality: MarketingQualityReport }> {
  const res = await fetch(
    `/api/v1/marketing/properties/${encodeURIComponent(propertyId)}/drafts`,
    {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  if (!res.ok) {
    throw new Error(`Không thể lưu bản nháp (HTTP ${res.status}).`);
  }
  const body = (await res.json()) as {
    data: { draft: MarketingDraftRecord; quality: MarketingQualityReport };
  };
  return body.data;
}

export async function updateMarketingDraft(
  draftId: string,
  payload: {
    headline?: string;
    body?: string;
    caption?: string | null;
    hashtags?: string | null;
    cta?: string | null;
    status?: "DRAFT" | "READY" | "ARCHIVED";
  },
): Promise<{ draft: MarketingDraftRecord; quality: MarketingQualityReport }> {
  const res = await fetch(
    `/api/v1/marketing/drafts/${encodeURIComponent(draftId)}`,
    {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  if (!res.ok) {
    throw new Error(`Không thể cập nhật bản nháp (HTTP ${res.status}).`);
  }
  const body = (await res.json()) as {
    data: { draft: MarketingDraftRecord; quality: MarketingQualityReport };
  };
  return body.data;
}
