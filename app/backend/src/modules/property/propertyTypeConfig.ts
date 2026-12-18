export const CATEGORY_GROUPS = [
  "RESIDENTIAL",
  "LAND",
  "COMMERCIAL",
  "INDUSTRIAL",
  "OTHER",
] as const;

export type CategoryGroup = (typeof CATEGORY_GROUPS)[number];

export const CUSTOM_FIELD_VALUE_TYPES = [
  "TEXT",
  "NUMBER",
  "BOOLEAN",
  "DATE",
  "SELECT",
] as const;

export type CustomFieldValueType = (typeof CUSTOM_FIELD_VALUE_TYPES)[number];

/**
 * Validates a strict ISO calendar date (`YYYY-MM-DD`) without timezone-dependent
 * normalization (rejects impossible dates such as `2026-02-31` or `2025-02-29`).
 */
export function isValidCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export interface CustomFieldDefinition {
  fieldKey: string;
  fieldLabel: string;
  valueType: CustomFieldValueType;
  options?: readonly string[];
}

export interface PropertyTypeDefinition {
  code: string;
  categoryGroup: CategoryGroup;
  displayName: string;
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
  customFields: readonly CustomFieldDefinition[];
}

const COMMON_RESIDENTIAL_FIELDS: readonly CustomFieldDefinition[] = [
  { fieldKey: "bedrooms", fieldLabel: "Số phòng ngủ", valueType: "NUMBER" },
  { fieldKey: "bathrooms", fieldLabel: "Số phòng tắm", valueType: "NUMBER" },
  { fieldKey: "floors", fieldLabel: "Số tầng", valueType: "NUMBER" },
  {
    fieldKey: "direction",
    fieldLabel: "Hướng",
    valueType: "SELECT",
    options: [
      "Đông",
      "Tây",
      "Nam",
      "Bắc",
      "Đông Bắc",
      "Đông Nam",
      "Tây Bắc",
      "Tây Nam",
    ],
  },
  {
    fieldKey: "legal_status",
    fieldLabel: "Pháp lý",
    valueType: "SELECT",
    options: ["Sổ hồng / Sổ đỏ", "Hợp đồng mua bán", "Giấy tờ khác"],
  },
];

const COMMON_LAND_FIELDS: readonly CustomFieldDefinition[] = [
  { fieldKey: "frontage_m", fieldLabel: "Mặt tiền (m)", valueType: "NUMBER" },
  {
    fieldKey: "road_width_m",
    fieldLabel: "Đường rộng (m)",
    valueType: "NUMBER",
  },
  {
    fieldKey: "legal_status",
    fieldLabel: "Pháp lý",
    valueType: "SELECT",
    options: ["Sổ đỏ", "Đang chờ sổ", "Giấy tờ khác"],
  },
];

export const DEFAULT_PROPERTY_TYPES: readonly PropertyTypeDefinition[] = [
  {
    code: "TOWNHOUSE",
    categoryGroup: "RESIDENTIAL",
    displayName: "Nhà phố",
    isDefault: true,
    isActive: true,
    sortOrder: 1,
    customFields: [
      ...COMMON_RESIDENTIAL_FIELDS,
      {
        fieldKey: "frontage_m",
        fieldLabel: "Mặt tiền (m)",
        valueType: "NUMBER",
      },
    ],
  },
  {
    code: "VILLA",
    categoryGroup: "RESIDENTIAL",
    displayName: "Biệt thự",
    isDefault: true,
    isActive: true,
    sortOrder: 2,
    customFields: [
      ...COMMON_RESIDENTIAL_FIELDS,
      { fieldKey: "has_pool", fieldLabel: "Có hồ bơi", valueType: "BOOLEAN" },
    ],
  },
  {
    code: "APARTMENT",
    categoryGroup: "RESIDENTIAL",
    displayName: "Căn hộ chung cư",
    isDefault: true,
    isActive: true,
    sortOrder: 3,
    customFields: [
      { fieldKey: "bedrooms", fieldLabel: "Số phòng ngủ", valueType: "NUMBER" },
      {
        fieldKey: "bathrooms",
        fieldLabel: "Số phòng tắm",
        valueType: "NUMBER",
      },
      { fieldKey: "floor_number", fieldLabel: "Tầng số", valueType: "NUMBER" },
      { fieldKey: "block_tower", fieldLabel: "Block / Tòa", valueType: "TEXT" },
    ],
  },
  {
    code: "SHOPHOUSE",
    categoryGroup: "COMMERCIAL",
    displayName: "Shophouse",
    isDefault: true,
    isActive: true,
    sortOrder: 4,
    customFields: [
      { fieldKey: "floors", fieldLabel: "Số tầng", valueType: "NUMBER" },
      {
        fieldKey: "frontage_m",
        fieldLabel: "Mặt tiền (m)",
        valueType: "NUMBER",
      },
    ],
  },
  {
    code: "RESIDENTIAL_LAND",
    categoryGroup: "LAND",
    displayName: "Đất ở",
    isDefault: true,
    isActive: true,
    sortOrder: 5,
    customFields: COMMON_LAND_FIELDS,
  },
  {
    code: "PROJECT_LAND",
    categoryGroup: "LAND",
    displayName: "Đất dự án",
    isDefault: true,
    isActive: true,
    sortOrder: 6,
    customFields: [
      ...COMMON_LAND_FIELDS,
      { fieldKey: "project_name", fieldLabel: "Tên dự án", valueType: "TEXT" },
    ],
  },
  {
    code: "AGRICULTURAL_LAND",
    categoryGroup: "LAND",
    displayName: "Đất nông nghiệp",
    isDefault: true,
    isActive: true,
    sortOrder: 7,
    customFields: COMMON_LAND_FIELDS,
  },
  {
    code: "OFFICE",
    categoryGroup: "COMMERCIAL",
    displayName: "Văn phòng",
    isDefault: true,
    isActive: true,
    sortOrder: 8,
    customFields: [
      { fieldKey: "floor_number", fieldLabel: "Tầng số", valueType: "NUMBER" },
      {
        fieldKey: "has_elevator",
        fieldLabel: "Có thang máy",
        valueType: "BOOLEAN",
      },
    ],
  },
  {
    code: "RETAIL_SPACE",
    categoryGroup: "COMMERCIAL",
    displayName: "Mặt bằng kinh doanh",
    isDefault: true,
    isActive: true,
    sortOrder: 9,
    customFields: [
      {
        fieldKey: "frontage_m",
        fieldLabel: "Mặt tiền (m)",
        valueType: "NUMBER",
      },
    ],
  },
  {
    code: "WAREHOUSE_FACTORY",
    categoryGroup: "INDUSTRIAL",
    displayName: "Kho / Nhà xưởng",
    isDefault: true,
    isActive: true,
    sortOrder: 10,
    customFields: [
      {
        fieldKey: "ceiling_height_m",
        fieldLabel: "Chiều cao trần (m)",
        valueType: "NUMBER",
      },
      {
        fieldKey: "three_phase_power",
        fieldLabel: "Điện 3 pha",
        valueType: "BOOLEAN",
      },
    ],
  },
  {
    code: "SERVICED_APARTMENT",
    categoryGroup: "RESIDENTIAL",
    displayName: "Căn hộ dịch vụ / Phòng trọ",
    isDefault: true,
    isActive: true,
    sortOrder: 11,
    customFields: [
      { fieldKey: "room_count", fieldLabel: "Số phòng", valueType: "NUMBER" },
      {
        fieldKey: "furnished",
        fieldLabel: "Đầy đủ nội thất",
        valueType: "BOOLEAN",
      },
    ],
  },
  {
    code: "OTHER_PROPERTY",
    categoryGroup: "OTHER",
    displayName: "Loại hình khác",
    isDefault: true,
    isActive: true,
    sortOrder: 12,
    customFields: [
      {
        fieldKey: "custom_note",
        fieldLabel: "Đặc điểm bổ sung",
        valueType: "TEXT",
      },
    ],
  },
] as const;

const PROPERTY_TYPE_MAP = new Map<string, PropertyTypeDefinition>(
  DEFAULT_PROPERTY_TYPES.map((t) => [t.code, t]),
);

export function getPropertyTypeDefinition(
  code: string,
): PropertyTypeDefinition | undefined {
  return PROPERTY_TYPE_MAP.get(code);
}
