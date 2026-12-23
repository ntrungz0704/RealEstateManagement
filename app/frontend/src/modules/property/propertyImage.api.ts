async function imageApiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const hasBody = init?.body !== undefined && !(init.body instanceof FormData);
  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers: {
      ...(hasBody ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export type ImageOriginType =
  | "USER_UPLOADED"
  | "OWNER_PROVIDED"
  | "EXTERNAL_DISCOVERED"
  | "PARTNER_FEED";

export type ImageRole =
  | "EXTERIOR"
  | "INTERIOR"
  | "FLOORPLAN"
  | "LEGAL_DOC"
  | "GENERAL";

export type ImageStatus =
  | "ACTIVE"
  | "BROKEN"
  | "EXPIRED"
  | "BLOCKED"
  | "REMOVED";

export type ImageAuthStatus =
  | "VERIFIED_ALLOWED"
  | "ALLOWED_WITH_CONDITIONS"
  | "PERMISSION_REQUIRED"
  | "NOT_ALLOWED"
  | "UNKNOWN";

export interface UnifiedPropertyImageItem {
  id: string;
  recordSource: "LOCAL_MEDIA" | "IMAGE_REF";
  propertyId: string;
  originType: ImageOriginType;
  imageRole: ImageRole;
  status: ImageStatus;
  isPrimary: boolean;
  displayOrder: number;
  authorizationStatus: ImageAuthStatus;
  displayPermission: ImageAuthStatus;
  retentionPermission: ImageAuthStatus;
  canDisplayImage: boolean;
  canUseForMarketing: boolean;
  localUrl: string | null;
  originalUrl: string | null;
  sourceListingUrl: string | null;
  attributionText: string | null;
  fileName: string | null;
  mimeType: string | null;
  fileSizeBytes: number | null;
  createdAt: string;
}

export interface PrimaryThumbnailSummary {
  propertyId: string;
  thumbnailUrl: string | null;
  originType: ImageOriginType | null;
  authorizationStatus: ImageAuthStatus | null;
  totalCount: number;
  displayableCount: number;
  pendingPermissionCount: number;
  unavailableCount: number;
}

export const IMAGE_ORIGIN_LABELS: Record<ImageOriginType, string> = {
  USER_UPLOADED: "Ảnh tải lên",
  OWNER_PROVIDED: "Ảnh chủ nhà cung cấp",
  EXTERNAL_DISCOVERED: "Ảnh tham chiếu từ nguồn",
  PARTNER_FEED: "Ảnh đối tác được cấp quyền",
};

export const IMAGE_ROLE_LABELS: Record<ImageRole, string> = {
  EXTERIOR: "Mặt tiền / Ngoại thất",
  INTERIOR: "Nội thất",
  FLOORPLAN: "Mặt bằng",
  LEGAL_DOC: "Hồ sơ pháp lý",
  GENERAL: "Ảnh chung",
};

export async function listPropertyImages(
  propertyId: string,
): Promise<UnifiedPropertyImageItem[]> {
  const res = await imageApiFetch<{ ok: boolean; data: UnifiedPropertyImageItem[] }>(
    `/api/v1/properties/${propertyId}/images`,
  );
  return res.data;
}

export async function getPrimaryThumbnailsBatch(
  propertyIds: string[],
): Promise<Record<string, PrimaryThumbnailSummary>> {
  if (propertyIds.length === 0) return {};
  const res = await imageApiFetch<{
    ok: boolean;
    data: Record<string, PrimaryThumbnailSummary>;
  }>("/api/v1/properties/thumbnails/batch", {
    method: "POST",
    body: JSON.stringify({ propertyIds }),
  });
  return res.data;
}

export async function setPrimaryPropertyImage(
  propertyId: string,
  imageId: string,
  recordSource: "LOCAL_MEDIA" | "IMAGE_REF",
): Promise<void> {
  await imageApiFetch(
    `/api/v1/properties/${propertyId}/images/${imageId}/primary`,
    {
      method: "PATCH",
      body: JSON.stringify({ recordSource }),
    },
  );
}

export async function approvePropertyImageDisplay(
  propertyId: string,
  imageId: string,
): Promise<void> {
  await imageApiFetch(
    `/api/v1/properties/${encodeURIComponent(propertyId)}/images/${encodeURIComponent(imageId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ displayPermission: "ALLOWED" }),
    },
  );
}

export async function removePropertyImageRef(
  propertyId: string,
  imageId: string,
): Promise<void> {
  await imageApiFetch(`/api/v1/properties/${propertyId}/images/${imageId}`, {
    method: "DELETE",
  });
}
