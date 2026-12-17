export const VERIFICATION_GROUPS = [
  "ADDRESS_LOCATION",
  "PRICE",
  "AREA_FEATURES",
  "LEGAL_STATUS",
  "IMAGES_CONDITION",
  "OWNER_SOURCE",
] as const;

export type VerificationGroup = (typeof VERIFICATION_GROUPS)[number];

export const VERIFICATION_GROUP_LABELS: Record<VerificationGroup, string> = {
  ADDRESS_LOCATION: "Địa chỉ / vị trí",
  PRICE: "Giá bán / thuê",
  AREA_FEATURES: "Diện tích / đặc điểm",
  LEGAL_STATUS: "Pháp lý",
  IMAGES_CONDITION: "Ảnh / hiện trạng",
  OWNER_SOURCE: "Chủ sở hữu / nguồn",
};
