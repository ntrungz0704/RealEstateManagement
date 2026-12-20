import type { PropertyProfile } from "./property.api";

export type PropertyTier =
  | "Rất tiềm năng"
  | "Tiềm năng tốt"
  | "Trung bình"
  | "Cần cân nhắc"
  | "Khó thanh khoản";

export interface ScoreBreakdownItem {
  label: string;
  points: number;
  evidence: string;
}

export interface PropertyScoreResult {
  score: number;
  tier: PropertyTier;
  tierSummary: string;
  tierClass: string;
  breakdown: ScoreBreakdownItem[];
}

function getField(prop: PropertyProfile, key: string): string | null {
  const f = prop.customFields?.find((cf) => cf.fieldKey === key);
  const v = f?.fieldValue?.trim();
  return v && v.length > 0 ? v : null;
}

export function evaluatePropertyScore(
  prop: PropertyProfile,
): PropertyScoreResult {
  const breakdown: ScoreBreakdownItem[] = [];
  let score = 0;

  // 1. Đơn giá / m²
  if (prop.unitPricePerSqm !== null && prop.unitPricePerSqm > 0) {
    const trPerSqm = prop.unitPricePerSqm / 1_000_000;
    if (trPerSqm <= 100) {
      score += 20;
      breakdown.push({
        label: "Đơn giá / m² rất tốt (≤ 100 tr/m²)",
        points: 20,
        evidence: `${trPerSqm.toFixed(1)} tr/m²`,
      });
    } else if (trPerSqm <= 140) {
      score += 12;
      breakdown.push({
        label: "Đơn giá / m² hợp lý (≤ 140 tr/m²)",
        points: 12,
        evidence: `${trPerSqm.toFixed(1)} tr/m²`,
      });
    } else if (trPerSqm <= 180) {
      score += 6;
      breakdown.push({
        label: "Đơn giá / m² trung bình (≤ 180 tr/m²)",
        points: 6,
        evidence: `${trPerSqm.toFixed(1)} tr/m²`,
      });
    }
  }

  // 2. Mặt tiền
  const frontageRaw = getField(prop, "frontage_m");
  const frontage = frontageRaw ? Number(frontageRaw.replace(",", ".")) : NaN;
  if (Number.isFinite(frontage) && frontage > 0) {
    if (frontage >= 5) {
      score += 15;
      breakdown.push({
        label: "Mặt tiền rộng (≥ 5m)",
        points: 15,
        evidence: `${frontage}m`,
      });
    } else if (frontage >= 4) {
      score += 10;
      breakdown.push({
        label: "Mặt tiền chuẩn (≥ 4m)",
        points: 10,
        evidence: `${frontage}m`,
      });
    } else if (frontage >= 3.5) {
      score += 5;
      breakdown.push({
        label: "Mặt tiền khá (≥ 3.5m)",
        points: 5,
        evidence: `${frontage}m`,
      });
    }
  }

  // 3. Diện tích đất
  if (prop.areaSqm !== null && prop.areaSqm > 0) {
    if (prop.areaSqm >= 60) {
      score += 15;
      breakdown.push({
        label: "Diện tích rộng (≥ 60 m²)",
        points: 15,
        evidence: `${prop.areaSqm} m²`,
      });
    } else if (prop.areaSqm >= 40) {
      score += 10;
      breakdown.push({
        label: "Diện tích chuẩn (≥ 40 m²)",
        points: 10,
        evidence: `${prop.areaSqm} m²`,
      });
    } else if (prop.areaSqm >= 30) {
      score += 5;
      breakdown.push({
        label: "Diện tích vừa (≥ 30 m²)",
        points: 5,
        evidence: `${prop.areaSqm} m²`,
      });
    }
  }

  // 4. Kết cấu số tầng
  const floorsRaw = getField(prop, "floors");
  const floors = floorsRaw ? Number(floorsRaw) : NaN;
  if (Number.isFinite(floors) && floors > 0) {
    if (floors >= 4) {
      score += 12;
      breakdown.push({
        label: "Kết cấu cao tầng (≥ 4 tầng)",
        points: 12,
        evidence: `${floors} tầng`,
      });
    } else if (floors >= 3) {
      score += 8;
      breakdown.push({
        label: "Kết cấu kiên cố (≥ 3 tầng)",
        points: 8,
        evidence: `${floors} tầng`,
      });
    } else if (floors >= 2) {
      score += 4;
      breakdown.push({
        label: "Nhà 2 tầng",
        points: 4,
        evidence: `${floors} tầng`,
      });
    }
  }

  // 5. Xác minh & Pháp lý
  if (prop.verificationStatus === "VERIFIED") {
    score += 15;
    breakdown.push({
      label: "Nguồn hàng đã xác minh",
      points: 15,
      evidence: "Đã xác minh",
    });
  }
  const notesLower = (prop.notes ?? "").toLowerCase();
  if (/sổ hồng|sổ đỏ|hoàn công|pháp lý chuẩn/.test(notesLower)) {
    score += 10;
    breakdown.push({
      label: "Pháp lý rõ ràng (Sổ hồng / Sổ đỏ)",
      points: 10,
      evidence: "Ghi chú pháp lý",
    });
  }

  // 6. Lợi thế đường / hẻm / mặt tiền
  if (/mặt tiền|ô tô|xe hơi|kinh doanh|hẻm thông/.test(notesLower)) {
    score += 13;
    breakdown.push({
      label: "Đường rộng / Ô tô / Kinh doanh",
      points: 13,
      evidence: "Từ mô tả BĐS",
    });
  }

  const clamped = Math.min(100, Math.max(0, score));
  let tier: PropertyTier = "Khó thanh khoản";
  let tierSummary = "Ít tiêu chí đạt chuẩn hoặc thiếu dữ liệu, cần khảo sát kỹ trước khi dẫn khách.";
  let tierClass = "bg-red-50 text-red-700 border-red-200";
  if (clamped >= 75) {
    tier = "Rất tiềm năng";
    tierSummary = "Giá/m², thông số và pháp lý rất nổi bật — nên ưu tiên đẩy bán và dẫn khách ngay.";
    tierClass = "bg-emerald-50 text-emerald-700 border-emerald-200";
  } else if (clamped >= 60) {
    tier = "Tiềm năng tốt";
    tierSummary = "Thông số cân đối, dễ thanh khoản — phù hợp đưa vào danh sách gợi ý cho khách.";
    tierClass = "bg-blue-50 text-blue-700 border-blue-200";
  } else if (clamped >= 45) {
    tier = "Trung bình";
    tierSummary = "Đạt mức cơ bản của thị trường — cần thương lượng giá hoặc chọn đúng tệp khách.";
    tierClass = "bg-amber-50 text-amber-800 border-amber-200";
  } else if (clamped >= 30) {
    tier = "Cần cân nhắc";
    tierSummary = "Còn một số hạn chế về giá/m², mặt tiền hoặc thông tin chưa đầy đủ.";
    tierClass = "bg-orange-50 text-orange-700 border-orange-200";
  }

  return { score: clamped, tier, tierSummary, tierClass, breakdown };
}
