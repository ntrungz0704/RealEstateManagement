import type {
  ImportTargetField,
  NormalizedPropertyPayload,
  RowValidationError,
} from "./import.types.js";
import {
  isValidCalendarDate,
  type PropertyTypeDefinition,
} from "../property/propertyTypeConfig.js";

import { PRESET_METADATA_CUSTOM_FIELD_LABELS } from "./import.presets.js";
import { parseImportImageUrls } from "./import.imageDiscovery.js";

const VALID_AVAILABILITY_STATUSES = [
  "NEWLY_COLLECTED",
  "FOR_SALE",
  "FOR_RENT",
  "ON_HOLD",
  "TRANSACTED",
  "UNAVAILABLE",
] as const;

const VALID_VERIFICATION_STATUSES = [
  "UNVERIFIED",
  "IN_PROGRESS",
  "VERIFIED",
  "NEEDS_REVERIFICATION",
] as const;

function normText(input: string): string {
  return input.normalize("NFC").toLocaleLowerCase("vi").trim();
}

export function normalizePriceVnd(raw: string): {
  value: number | null;
  error?: string;
} {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return { value: null };
  }

  const lower = normText(trimmed);
  if (lower.startsWith("-")) {
    return { value: null, error: "Giá không được là số âm." };
  }

  // Unit-based: tỷ / ty / triệu / trieu / tr
  const unitMatch = lower.match(
    /^(\d+(?:[.,]\d+)?)\s*(tỷ|ty|triệu|trieu|tr)(?:\s*(?:vnđ|vnd|đ|d))?$/i,
  );
  if (unitMatch) {
    const numStr = unitMatch[1]!.replace(",", ".");
    const num = Number(numStr);
    if (!Number.isFinite(num) || num < 0) {
      return { value: null, error: "Giá trị giá không hợp lệ." };
    }
    const unit = unitMatch[2]!;
    const multiplier =
      unit === "tỷ" || unit === "ty" ? 1_000_000_000 : 1_000_000;
    return { value: Math.round(num * multiplier) };
  }

  // Strip optional currency suffix
  const stripped = lower.replace(/\s*(?:vnđ|vnd|đ|d)$/i, "").trim();

  // Plain digits
  if (/^\d+$/.test(stripped)) {
    const num = Number(stripped);
    if (!Number.isFinite(num) || num < 0) {
      return { value: null, error: "Giá trị giá không hợp lệ." };
    }
    return { value: num };
  }

  // Grouped thousands with dots: e.g. 500.000.000 or 7.500.000.000
  if (/^\d{1,3}(?:\.\d{3})+$/.test(stripped)) {
    const num = Number(stripped.replace(/\./g, ""));
    return { value: num };
  }

  // Grouped thousands with commas: e.g. 500,000,000
  if (/^\d{1,3}(?:,\d{3})+$/.test(stripped)) {
    const num = Number(stripped.replace(/,/g, ""));
    return { value: num };
  }

  return {
    value: null,
    error: `Định dạng giá không hợp lệ hoặc mơ hồ: "${raw}".`,
  };
}

export function normalizeAreaSqm(raw: string): {
  value: number | null;
  error?: string;
} {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return { value: null };
  }

  const lower = normText(trimmed);
  if (lower.startsWith("-")) {
    return { value: null, error: "Diện tích phải lớn hơn 0." };
  }

  // Support single area ("37 m²") and Thiên Khôi dual area ("54/38 m²", "87/130 m²")
  const match = lower.match(
    /^(\d+(?:[.,]\d+)?)(?:\s*\/\s*\d+(?:[.,]\d+)?)?\s*(?:m2|m²|mét vuông|met vuong)?$/i,
  );
  if (!match) {
    return {
      value: null,
      error: `Định dạng diện tích không hợp lệ: "${raw}".`,
    };
  }

  const num = Number(match[1]!.replace(",", "."));
  if (!Number.isFinite(num) || num <= 0) {
    return { value: null, error: "Diện tích phải lớn hơn 0." };
  }

  return { value: num };
}

export function normalizeTransactionType(raw: string): {
  value: "SALE" | "RENT";
  error?: string;
} {
  const lower = normText(raw);
  if (lower === "" || lower === "sale" || lower === "bán" || lower === "ban") {
    return { value: "SALE" };
  }
  if (
    lower === "rent" ||
    lower === "thuê" ||
    lower === "thue" ||
    lower === "cho thuê" ||
    lower === "cho thue"
  ) {
    return { value: "RENT" };
  }
  return {
    value: "SALE",
    error: `Loại giao dịch không hợp lệ: "${raw}". Chỉ chấp nhận SALE/Bán hoặc RENT/Thuê.`,
  };
}

export function normalizePropertyTypeCode(
  raw: string,
  catalog: readonly PropertyTypeDefinition[],
): { value: string; error?: string } {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return { value: "TOWNHOUSE" };
  }
  const lower = normText(trimmed);
  const byCode = catalog.find((c) => c.code.toLowerCase() === lower);
  if (byCode) return { value: byCode.code };

  const byName = catalog.find((c) => normText(c.displayName) === lower);
  if (byName) return { value: byName.code };

  // Common aliases (e.g. LAND / LAND_PLOT / Đất nền -> matching catalog entry)
  if (lower === "land" || lower === "land_plot" || lower.includes("dat")) {
    const landType = catalog.find(
      (c) => /land|dat/i.test(c.code) || normText(c.displayName).includes("dat"),
    );
    if (landType) return { value: landType.code };
  }

  return {
    value: "TOWNHOUSE",
    error: `Loại hình BĐS không hợp lệ: "${raw}".`,
  };
}

export function normalizeAvailabilityStatus(raw: string): {
  value: (typeof VALID_AVAILABILITY_STATUSES)[number];
  error?: string;
} {
  const trimmed = raw.trim();
  if (trimmed === "") return { value: "NEWLY_COLLECTED" };
  const upper = trimmed.toUpperCase();
  if ((VALID_AVAILABILITY_STATUSES as readonly string[]).includes(upper)) {
    return { value: upper as (typeof VALID_AVAILABILITY_STATUSES)[number] };
  }
  const lower = normText(trimmed);
  const viMap: Record<string, (typeof VALID_AVAILABILITY_STATUSES)[number]> = {
    "mới thu thập": "NEWLY_COLLECTED",
    "đang bán": "FOR_SALE",
    "đang cho thuê": "FOR_RENT",
    "tạm giữ": "ON_HOLD",
    "đã giao dịch": "TRANSACTED",
    "không khả dụng": "UNAVAILABLE",
  };
  if (viMap[lower]) return { value: viMap[lower]! };
  return {
    value: "NEWLY_COLLECTED",
    error: `Trạng thái nguồn hàng không hợp lệ: "${raw}".`,
  };
}

export function normalizeVerificationStatus(raw: string): {
  value: (typeof VALID_VERIFICATION_STATUSES)[number];
  error?: string;
} {
  const trimmed = raw.trim();
  if (trimmed === "") return { value: "UNVERIFIED" };
  const upper = trimmed.toUpperCase();
  if ((VALID_VERIFICATION_STATUSES as readonly string[]).includes(upper)) {
    return { value: upper as (typeof VALID_VERIFICATION_STATUSES)[number] };
  }
  const lower = normText(trimmed);
  const viMap: Record<string, (typeof VALID_VERIFICATION_STATUSES)[number]> = {
    "chưa xác minh": "UNVERIFIED",
    "đang xác minh": "IN_PROGRESS",
    "đã xác minh": "VERIFIED",
    "cần xác minh lại": "NEEDS_REVERIFICATION",
  };
  if (viMap[lower]) return { value: viMap[lower]! };
  return {
    value: "UNVERIFIED",
    error: `Trạng thái xác minh không hợp lệ: "${raw}".`,
  };
}

export function mapAndNormalizeRow(
  rowNumber: number,
  raw: Record<string, string>,
  mappings: Record<string, ImportTargetField | "">,
  catalog: readonly PropertyTypeDefinition[],
  defaultPropertyTypeCode = "TOWNHOUSE",
): {
  normalized: NormalizedPropertyPayload | null;
  errors: RowValidationError[];
} {
  const errors: RowValidationError[] = [];

  const getMapped = (
    target: ImportTargetField,
  ): { col: string; val: string } => {
    for (const [col, mappedTarget] of Object.entries(mappings)) {
      if (mappedTarget === target) {
        return { col, val: raw[col] ?? "" };
      }
    }
    return { col: "", val: "" };
  };

  const titleEntry = getMapped("title");
  const title = titleEntry.val.trim();
  if (!title) {
    errors.push({
      rowNumber,
      sourceColumn: titleEntry.col || "(Tiêu đề)",
      targetField: "title",
      originalValue: titleEntry.val,
      message: "Tiêu đề BĐS là bắt buộc và không được để trống.",
    });
  }

  const txEntry = getMapped("transactionType");
  const txRes = normalizeTransactionType(txEntry.val);
  if (txRes.error) {
    errors.push({
      rowNumber,
      sourceColumn: txEntry.col,
      targetField: "transactionType",
      originalValue: txEntry.val,
      message: txRes.error,
    });
  }

  const typeEntry = getMapped("propertyTypeCode");
  const typeRes = normalizePropertyTypeCode(
    typeEntry.val || defaultPropertyTypeCode,
    catalog,
  );
  if (typeRes.error) {
    errors.push({
      rowNumber,
      sourceColumn: typeEntry.col,
      targetField: "propertyTypeCode",
      originalValue: typeEntry.val,
      message: typeRes.error,
    });
  }

  const priceEntry = getMapped("priceVnd");
  const priceRes = normalizePriceVnd(priceEntry.val);
  if (priceRes.error) {
    errors.push({
      rowNumber,
      sourceColumn: priceEntry.col,
      targetField: "priceVnd",
      originalValue: priceEntry.val,
      message: priceRes.error,
    });
  }

  const areaEntry = getMapped("areaSqm");
  const areaRes = normalizeAreaSqm(areaEntry.val);
  if (areaRes.error) {
    errors.push({
      rowNumber,
      sourceColumn: areaEntry.col,
      targetField: "areaSqm",
      originalValue: areaEntry.val,
      message: areaRes.error,
    });
  }

  const availEntry = getMapped("availabilityStatus");
  const availRes = normalizeAvailabilityStatus(availEntry.val);
  if (availRes.error) {
    errors.push({
      rowNumber,
      sourceColumn: availEntry.col,
      targetField: "availabilityStatus",
      originalValue: availEntry.val,
      message: availRes.error,
    });
  }

  const verifEntry = getMapped("verificationStatus");
  const verifRes = normalizeVerificationStatus(verifEntry.val);
  if (verifRes.error) {
    errors.push({
      rowNumber,
      sourceColumn: verifEntry.col,
      targetField: "verificationStatus",
      originalValue: verifEntry.val,
      message: verifRes.error,
    });
  }

  const typeDef = catalog.find((c) => c.code === typeRes.value);
  const customFields: NormalizedPropertyPayload["customFields"] = [];
  for (const [col, target] of Object.entries(mappings)) {
    if (typeof target === "string" && target.startsWith("custom:")) {
      const fieldKey = target.slice("custom:".length).trim();
      const val = (raw[col] ?? "").trim();
      if (!fieldKey) continue;

      const fieldDef = typeDef?.customFields.find(
        (cf) => cf.fieldKey === fieldKey,
      );
      if (!fieldDef) {
        const presetLabel = PRESET_METADATA_CUSTOM_FIELD_LABELS[fieldKey];
        if (presetLabel) {
          if (val !== "") {
            customFields.push({
              fieldKey,
              fieldLabel: presetLabel,
              fieldValue: val,
              valueType: "TEXT",
            });
          }
          continue;
        }
        errors.push({
          rowNumber,
          sourceColumn: col,
          targetField: target,
          originalValue: val,
          message: `Trường tùy chỉnh "${fieldKey}" không thuộc loại hình BĐS "${typeRes.value}".`,
        });
        continue;
      }

      if (val === "") continue;

      if (fieldDef.valueType === "NUMBER") {
        const normalizedVal = normText(val);
        let num: number = NaN;
        if (
          fieldKey === "floors" &&
          (normalizedVal === "đất" ||
            normalizedVal === "dat" ||
            normalizedVal === "đất trống" ||
            normalizedVal === "dat trong")
        ) {
          num = 0;
        } else if (
          fieldKey === "floors" &&
          (normalizedVal === "cấp 4" ||
            normalizedVal === "cap 4" ||
            normalizedVal === "trệt" ||
            normalizedVal === "tret")
        ) {
          num = 1;
        } else {
          const cleanedNum = normalizedVal.match(
            /^(-?\d+(?:[.,]\d+)?)(?:\s*\/\s*\d+(?:[.,]\d+)?)?\s*(?:m|mét|met|m2|m²|tầng|tang|lầu|lau|pn|wc|phòng|phong|%|năm|nam)?$/i,
          );
          num = cleanedNum ? Number(cleanedNum[1]!.replace(",", ".")) : NaN;
        }
        if (!Number.isFinite(num)) {
          errors.push({
            rowNumber,
            sourceColumn: col,
            targetField: target,
            originalValue: val,
            message: `Trường "${fieldDef.fieldLabel}" phải là số hợp lệ.`,
          });
          continue;
        }
        customFields.push({
          fieldKey,
          fieldLabel: fieldDef.fieldLabel,
          fieldValue: String(num),
          valueType: "NUMBER",
        });
      } else if (fieldDef.valueType === "BOOLEAN") {
        const lower = normText(val);
        let boolStr: string | null = null;
        if (["true", "1", "có", "co", "yes"].includes(lower)) boolStr = "true";
        else if (["false", "0", "không", "khong", "no"].includes(lower))
          boolStr = "false";
        if (!boolStr) {
          errors.push({
            rowNumber,
            sourceColumn: col,
            targetField: target,
            originalValue: val,
            message: `Trường "${fieldDef.fieldLabel}" phải là giá trị đúng/sai (true/false hoặc có/không).`,
          });
          continue;
        }
        customFields.push({
          fieldKey,
          fieldLabel: fieldDef.fieldLabel,
          fieldValue: boolStr,
          valueType: "BOOLEAN",
        });
      } else if (fieldDef.valueType === "SELECT") {
        const matchedOpt = fieldDef.options?.find(
          (opt) => normText(opt) === normText(val),
        );
        if (!matchedOpt) {
          errors.push({
            rowNumber,
            sourceColumn: col,
            targetField: target,
            originalValue: val,
            message: `Giá trị "${val}" không hợp lệ cho trường "${fieldDef.fieldLabel}".`,
          });
          continue;
        }
        customFields.push({
          fieldKey,
          fieldLabel: fieldDef.fieldLabel,
          fieldValue: matchedOpt,
          valueType: "SELECT",
        });
      } else if (fieldDef.valueType === "DATE") {
        if (!isValidCalendarDate(val)) {
          errors.push({
            rowNumber,
            sourceColumn: col,
            targetField: target,
            originalValue: val,
            message: `Trường "${fieldDef.fieldLabel}" phải là ngày hợp lệ (YYYY-MM-DD).`,
          });
          continue;
        }
        customFields.push({
          fieldKey,
          fieldLabel: fieldDef.fieldLabel,
          fieldValue: val,
          valueType: "DATE",
        });
      } else {
        customFields.push({
          fieldKey,
          fieldLabel: fieldDef.fieldLabel,
          fieldValue: val,
          valueType: "TEXT",
        });
      }
    }
  }

  if (errors.length > 0) {
    return { normalized: null, errors };
  }

  return {
    normalized: {
      title,
      transactionType: txRes.value,
      propertyTypeCode: typeRes.value,
      priceVnd: priceRes.value,
      areaSqm: areaRes.value,
      addressLine: getMapped("addressLine").val.trim() || null,
      ward: getMapped("ward").val.trim() || null,
      district: getMapped("district").val.trim() || null,
      province: getMapped("province").val.trim() || null,
      availabilityStatus: availRes.value,
      verificationStatus: verifRes.value,
      notes: getMapped("notes").val.trim() || null,
      externalUrl: getMapped("externalUrl").val.trim() || null,
      imageUrls: parseImportImageUrls(getMapped("imageUrls").val).validUrls,
      customFields,
    },
    errors: [],
  };
}
