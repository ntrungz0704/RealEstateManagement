import { and, eq, inArray, isNull } from "drizzle-orm";
import {
  customers,
  properties,
  propertyLocations,
  propertyVerifications,
  type CustomerRow,
} from "../../core/db/schema.js";
import type { SqliteConnection } from "../../core/db/sqlite.js";
import { AppError } from "../../core/errors/errorHandler.js";

export type FitClassification =
  | "RAT_PHU_HOP"
  | "PHU_HOP"
  | "CAN_XEM_XET"
  | "KHONG_PHU_HOP"
  | "CHUA_DU_DU_LIEU";

export const FIT_CLASSIFICATION_LABELS: Record<FitClassification, string> = {
  RAT_PHU_HOP: "Rất phù hợp",
  PHU_HOP: "Phù hợp",
  CAN_XEM_XET: "Cần xem xét",
  KHONG_PHU_HOP: "Không phù hợp",
  CHUA_DU_DU_LIEU: "Chưa đủ dữ liệu",
};

export type CriterionStatus = "MATCH" | "MISMATCH" | "UNKNOWN";

export interface FitCriterionResult {
  key: "price" | "location" | "area" | "propertyType" | "legal";
  label: string;
  isHardConstraint: boolean;
  status: CriterionStatus;
  weight: number;
  earned: number;
  customerRequirement: string | null;
  propertyValue: string | null;
  reason: string;
}

export interface CustomerFitWeights {
  price: number;
  location: number;
  area: number;
  propertyType: number;
  legal: number;
}

export const DEFAULT_FIT_WEIGHTS: CustomerFitWeights = {
  price: 30,
  location: 30,
  area: 20,
  propertyType: 15,
  legal: 5,
};

export interface PropertyMatchInput {
  id: string;
  code: string;
  title: string;
  transactionType: string;
  propertyTypeCode: string;
  priceVnd: number | null;
  areaSqm: number | null;
  verificationStatus: string;
  province: string | null;
  district: string | null;
  ward: string | null;
  fullAddress: string | null;
  legalVerificationStatus: string | null;
}

export interface CustomerFitResult {
  customerId: string;
  propertyId: string;
  propertyCode: string;
  propertyTitle: string;
  score: number | null;
  classification: FitClassification;
  classificationLabel: string;
  hasHardConflict: boolean;
  hardConflicts: string[];
  criteria: FitCriterionResult[];
  summary: string;
}

function normalizeVietnamese(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function formatBillion(vnd: number): string {
  if (vnd >= 1_000_000_000) {
    return `${Number((vnd / 1_000_000_000).toFixed(2))} tỷ`;
  }
  if (vnd >= 1_000_000) {
    return `${Number((vnd / 1_000_000).toFixed(1))} triệu`;
  }
  return `${vnd.toLocaleString("vi-VN")} đ`;
}

export function validateFitWeights(weights: CustomerFitWeights): void {
  const vals = [
    weights.price,
    weights.location,
    weights.area,
    weights.propertyType,
    weights.legal,
  ];
  for (const v of vals) {
    if (!Number.isFinite(v) || v < 0 || v > 100) {
      throw new AppError(
        400,
        "INVALID_FIT_WEIGHTS",
        "Trọng số đánh giá phải nằm trong khoảng 0 đến 100.",
      );
    }
  }
  const sum = vals.reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 100) > 0.001) {
    throw new AppError(
      400,
      "INVALID_FIT_WEIGHTS",
      `Tổng trọng số đánh giá phải bằng 100% (hiện tại: ${sum}%).`,
    );
  }
}

export function evaluateCustomerFit(
  customer: Pick<
    CustomerRow,
    | "id"
    | "budgetMinVnd"
    | "budgetMaxVnd"
    | "preferredPropertyType"
    | "preferredAreaMinSqm"
    | "preferredAreaMaxSqm"
    | "preferredLocation"
  >,
  property: PropertyMatchInput,
  weights: CustomerFitWeights = DEFAULT_FIT_WEIGHTS,
): CustomerFitResult {
  validateFitWeights(weights);

  const criteria: FitCriterionResult[] = [];
  const hardConflicts: string[] = [];

  const hasAnyCustomerReq =
    customer.budgetMinVnd !== null ||
    customer.budgetMaxVnd !== null ||
    Boolean(customer.preferredPropertyType?.trim()) ||
    customer.preferredAreaMinSqm !== null ||
    customer.preferredAreaMaxSqm !== null ||
    Boolean(customer.preferredLocation?.trim());

  // 1. Price / Budget (Hard constraint on max/min if specified)
  const budgetReqText =
    customer.budgetMinVnd !== null && customer.budgetMaxVnd !== null
      ? `${formatBillion(customer.budgetMinVnd)} – ${formatBillion(customer.budgetMaxVnd)}`
      : customer.budgetMaxVnd !== null
        ? `≤ ${formatBillion(customer.budgetMaxVnd)}`
        : customer.budgetMinVnd !== null
          ? `≥ ${formatBillion(customer.budgetMinVnd)}`
          : null;

  const propPriceText =
    property.priceVnd !== null ? formatBillion(property.priceVnd) : null;

  if (!budgetReqText) {
    criteria.push({
      key: "price",
      label: "Ngân sách / Giá chào",
      isHardConstraint: true,
      status: "UNKNOWN",
      weight: weights.price,
      earned: 0,
      customerRequirement: null,
      propertyValue: propPriceText,
      reason: "Khách hàng chưa thiết lập yêu cầu ngân sách.",
    });
  } else if (property.priceVnd === null) {
    criteria.push({
      key: "price",
      label: "Ngân sách / Giá chào",
      isHardConstraint: true,
      status: "UNKNOWN",
      weight: weights.price,
      earned: 0,
      customerRequirement: budgetReqText,
      propertyValue: null,
      reason: "BĐS chưa có thông tin giá chào — không thể đối chiếu ngân sách.",
    });
  } else {
    const overMax =
      customer.budgetMaxVnd !== null &&
      property.priceVnd > customer.budgetMaxVnd;
    const underMin =
      customer.budgetMinVnd !== null &&
      property.priceVnd < customer.budgetMinVnd;

    if (overMax) {
      const msg = `Giá chào (${propPriceText}) vượt ngân sách tối đa (${formatBillion(customer.budgetMaxVnd!)}).`;
      hardConflicts.push(msg);
      criteria.push({
        key: "price",
        label: "Ngân sách / Giá chào",
        isHardConstraint: true,
        status: "MISMATCH",
        weight: weights.price,
        earned: 0,
        customerRequirement: budgetReqText,
        propertyValue: propPriceText,
        reason: msg,
      });
    } else if (underMin) {
      const msg = `Giá chào (${propPriceText}) thấp hơn mức ngân sách tối thiểu (${formatBillion(customer.budgetMinVnd!)}).`;
      hardConflicts.push(msg);
      criteria.push({
        key: "price",
        label: "Ngân sách / Giá chào",
        isHardConstraint: true,
        status: "MISMATCH",
        weight: weights.price,
        earned: 0,
        customerRequirement: budgetReqText,
        propertyValue: propPriceText,
        reason: msg,
      });
    } else {
      criteria.push({
        key: "price",
        label: "Ngân sách / Giá chào",
        isHardConstraint: true,
        status: "MATCH",
        weight: weights.price,
        earned: weights.price,
        customerRequirement: budgetReqText,
        propertyValue: propPriceText,
        reason: `Giá chào (${propPriceText}) nằm trong ngân sách khách hàng (${budgetReqText}).`,
      });
    }
  }

  // 2. Location (Hard constraint if customer specified preferredLocation)
  const prefLoc = customer.preferredLocation?.trim() || null;
  const propLocParts = [
    property.ward,
    property.district,
    property.province,
    property.fullAddress,
  ].filter((v): v is string => Boolean(v && v.trim()));
  const propLocText =
    [property.ward, property.district, property.province]
      .filter((v): v is string => Boolean(v && v.trim()))
      .join(", ") || null;

  if (!prefLoc) {
    criteria.push({
      key: "location",
      label: "Khu vực mong muốn",
      isHardConstraint: true,
      status: "UNKNOWN",
      weight: weights.location,
      earned: 0,
      customerRequirement: null,
      propertyValue: propLocText,
      reason: "Khách hàng chưa thiết lập khu vực mong muốn.",
    });
  } else if (propLocParts.length === 0) {
    criteria.push({
      key: "location",
      label: "Khu vực mong muốn",
      isHardConstraint: true,
      status: "UNKNOWN",
      weight: weights.location,
      earned: 0,
      customerRequirement: prefLoc,
      propertyValue: null,
      reason: "BĐS chưa có thông tin địa chỉ / khu vực.",
    });
  } else {
    const normPropLoc = normalizeVietnamese(propLocParts.join(" "));
    const locTokens = prefLoc
      .split(/[,;/|]+/)
      .map((s) => normalizeVietnamese(s))
      .filter(Boolean);
    const matched = locTokens.some((tok) => normPropLoc.includes(tok));
    if (matched) {
      criteria.push({
        key: "location",
        label: "Khu vực mong muốn",
        isHardConstraint: true,
        status: "MATCH",
        weight: weights.location,
        earned: weights.location,
        customerRequirement: prefLoc,
        propertyValue: propLocText,
        reason: `Vị trí BĐS (${propLocText}) khớp với khu vực khách hàng yêu cầu (${prefLoc}).`,
      });
    } else {
      const msg = `Vị trí BĐS (${propLocText}) không thuộc khu vực yêu cầu (${prefLoc}).`;
      hardConflicts.push(msg);
      criteria.push({
        key: "location",
        label: "Khu vực mong muốn",
        isHardConstraint: true,
        status: "MISMATCH",
        weight: weights.location,
        earned: 0,
        customerRequirement: prefLoc,
        propertyValue: propLocText,
        reason: msg,
      });
    }
  }

  // 3. Area (Hard constraint on min/max if specified)
  const areaReqText =
    customer.preferredAreaMinSqm !== null &&
    customer.preferredAreaMaxSqm !== null
      ? `${customer.preferredAreaMinSqm} – ${customer.preferredAreaMaxSqm} m²`
      : customer.preferredAreaMinSqm !== null
        ? `≥ ${customer.preferredAreaMinSqm} m²`
        : customer.preferredAreaMaxSqm !== null
          ? `≤ ${customer.preferredAreaMaxSqm} m²`
          : null;

  const propAreaText =
    property.areaSqm !== null ? `${property.areaSqm} m²` : null;

  if (!areaReqText) {
    criteria.push({
      key: "area",
      label: "Diện tích",
      isHardConstraint: true,
      status: "UNKNOWN",
      weight: weights.area,
      earned: 0,
      customerRequirement: null,
      propertyValue: propAreaText,
      reason: "Khách hàng chưa thiết lập yêu cầu diện tích.",
    });
  } else if (property.areaSqm === null) {
    criteria.push({
      key: "area",
      label: "Diện tích",
      isHardConstraint: true,
      status: "UNKNOWN",
      weight: weights.area,
      earned: 0,
      customerRequirement: areaReqText,
      propertyValue: null,
      reason: "BĐS chưa có thông tin diện tích.",
    });
  } else {
    const underMin =
      customer.preferredAreaMinSqm !== null &&
      property.areaSqm < customer.preferredAreaMinSqm;
    const overMax =
      customer.preferredAreaMaxSqm !== null &&
      property.areaSqm > customer.preferredAreaMaxSqm;

    if (underMin) {
      const msg = `Diện tích (${propAreaText}) nhỏ hơn mức tối thiểu (${customer.preferredAreaMinSqm} m²).`;
      hardConflicts.push(msg);
      criteria.push({
        key: "area",
        label: "Diện tích",
        isHardConstraint: true,
        status: "MISMATCH",
        weight: weights.area,
        earned: 0,
        customerRequirement: areaReqText,
        propertyValue: propAreaText,
        reason: msg,
      });
    } else if (overMax) {
      const msg = `Diện tích (${propAreaText}) lớn hơn mức tối đa (${customer.preferredAreaMaxSqm} m²).`;
      hardConflicts.push(msg);
      criteria.push({
        key: "area",
        label: "Diện tích",
        isHardConstraint: true,
        status: "MISMATCH",
        weight: weights.area,
        earned: 0,
        customerRequirement: areaReqText,
        propertyValue: propAreaText,
        reason: msg,
      });
    } else {
      criteria.push({
        key: "area",
        label: "Diện tích",
        isHardConstraint: true,
        status: "MATCH",
        weight: weights.area,
        earned: weights.area,
        customerRequirement: areaReqText,
        propertyValue: propAreaText,
        reason: `Diện tích (${propAreaText}) đáp ứng yêu cầu (${areaReqText}).`,
      });
    }
  }

  // 4. Property Type (Hard constraint if specified)
  const prefType = customer.preferredPropertyType?.trim() || null;
  if (!prefType) {
    criteria.push({
      key: "propertyType",
      label: "Loại hình BĐS",
      isHardConstraint: true,
      status: "UNKNOWN",
      weight: weights.propertyType,
      earned: 0,
      customerRequirement: null,
      propertyValue: property.propertyTypeCode,
      reason: "Khách hàng chưa thiết lập loại hình BĐS mong muốn.",
    });
  } else {
    const matched =
      normalizeVietnamese(prefType) ===
      normalizeVietnamese(property.propertyTypeCode);
    if (matched) {
      criteria.push({
        key: "propertyType",
        label: "Loại hình BĐS",
        isHardConstraint: true,
        status: "MATCH",
        weight: weights.propertyType,
        earned: weights.propertyType,
        customerRequirement: prefType,
        propertyValue: property.propertyTypeCode,
        reason: `Loại hình BĐS (${property.propertyTypeCode}) khớp với yêu cầu khách hàng.`,
      });
    } else {
      const msg = `Loại hình BĐS (${property.propertyTypeCode}) khác yêu cầu (${prefType}).`;
      hardConflicts.push(msg);
      criteria.push({
        key: "propertyType",
        label: "Loại hình BĐS",
        isHardConstraint: true,
        status: "MISMATCH",
        weight: weights.propertyType,
        earned: 0,
        customerRequirement: prefType,
        propertyValue: property.propertyTypeCode,
        reason: msg,
      });
    }
  }

  // 5. Legal / Verification status (Weighted preference — never assumes unverified is valid)
  const legalStatus = property.legalVerificationStatus ?? property.verificationStatus;
  if (legalStatus === "VERIFIED") {
    criteria.push({
      key: "legal",
      label: "Pháp lý / Xác minh",
      isHardConstraint: false,
      status: "MATCH",
      weight: weights.legal,
      earned: weights.legal,
      customerRequirement: "Ưu tiên đã xác minh",
      propertyValue: "Đã xác minh",
      reason: "Thông tin pháp lý / hồ sơ BĐS đã được xác minh.",
    });
  } else if (legalStatus === "FAILED" || legalStatus === "ISSUE") {
    criteria.push({
      key: "legal",
      label: "Pháp lý / Xác minh",
      isHardConstraint: false,
      status: "MISMATCH",
      weight: weights.legal,
      earned: 0,
      customerRequirement: "Ưu tiên đã xác minh",
      propertyValue: "Có vấn đề / Chưa đạt",
      reason: "Hồ sơ pháp lý ghi nhận có vấn đề cần rà soát.",
    });
  } else {
    criteria.push({
      key: "legal",
      label: "Pháp lý / Xác minh",
      isHardConstraint: false,
      status: "UNKNOWN",
      weight: weights.legal,
      earned: 0,
      customerRequirement: "Ưu tiên đã xác minh",
      propertyValue: "Chưa xác minh",
      reason:
        "Thông tin pháp lý chưa được xác minh — hệ thống không tự mặc định là hợp lệ.",
    });
  }

  // Compute normalized score over evaluated (non-UNKNOWN) criteria
  const evaluatedCustomerCriteria = criteria.filter(
    (c) => c.key !== "legal" && c.status !== "UNKNOWN",
  );

  if (!hasAnyCustomerReq || evaluatedCustomerCriteria.length === 0) {
    return {
      customerId: customer.id,
      propertyId: property.id,
      propertyCode: property.code,
      propertyTitle: property.title,
      score: null,
      classification: "CHUA_DU_DU_LIEU",
      classificationLabel: FIT_CLASSIFICATION_LABELS.CHUA_DU_DU_LIEU,
      hasHardConflict: false,
      hardConflicts: [],
      criteria,
      summary: !hasAnyCustomerReq
        ? "Khách hàng chưa có tiêu chí nhu cầu nào để đối chiếu."
        : "Chưa đủ dữ liệu trên BĐS để đánh giá các tiêu chí của khách hàng.",
    };
  }

  const evaluatedAll = criteria.filter((c) => c.status !== "UNKNOWN");
  const totalEvaluatedWeight = evaluatedAll.reduce((acc, c) => acc + c.weight, 0);
  const totalEarnedWeight = evaluatedAll.reduce((acc, c) => acc + c.earned, 0);
  const rawScore =
    totalEvaluatedWeight > 0
      ? Math.round((totalEarnedWeight / totalEvaluatedWeight) * 100)
      : 0;

  const hasHardConflict = hardConflicts.length > 0;
  let classification: FitClassification;
  if (hasHardConflict) {
    classification = "KHONG_PHU_HOP";
  } else if (rawScore >= 80) {
    classification = "RAT_PHU_HOP";
  } else if (rawScore >= 60) {
    classification = "PHU_HOP";
  } else if (rawScore >= 40) {
    classification = "CAN_XEM_XET";
  } else {
    classification = "KHONG_PHU_HOP";
  }

  const matchedCount = criteria.filter((c) => c.status === "MATCH").length;
  const unknownCount = criteria.filter((c) => c.status === "UNKNOWN").length;
  const summary = hasHardConflict
    ? `Xung đột ${hardConflicts.length} điều kiện bắt buộc (${hardConflicts[0]}).`
    : `Đạt ${matchedCount}/${criteria.length} tiêu chí (${unknownCount} tiêu chí chưa đủ dữ liệu).`;

  return {
    customerId: customer.id,
    propertyId: property.id,
    propertyCode: property.code,
    propertyTitle: property.title,
    score: rawScore,
    classification,
    classificationLabel: FIT_CLASSIFICATION_LABELS[classification],
    hasHardConflict,
    hardConflicts,
    criteria,
    summary,
  };
}

export class MatchingService {
  constructor(private readonly dbConn: SqliteConnection) {}

  async evaluateForCustomer(
    customerId: string,
    propertyIds?: string[],
    weights: CustomerFitWeights = DEFAULT_FIT_WEIGHTS,
  ): Promise<{
    customer: Pick<
      CustomerRow,
      | "id"
      | "fullName"
      | "budgetMinVnd"
      | "budgetMaxVnd"
      | "preferredPropertyType"
      | "preferredAreaMinSqm"
      | "preferredAreaMaxSqm"
      | "preferredLocation"
    >;
    weights: CustomerFitWeights;
    results: CustomerFitResult[];
  }> {
    validateFitWeights(weights);

    const [customer] = await this.dbConn.db
      .select()
      .from(customers)
      .where(and(eq(customers.id, customerId), isNull(customers.deletedAt)))
      .limit(1);

    if (!customer) {
      throw new AppError(
        404,
        "CUSTOMER_NOT_FOUND",
        "Không tìm thấy khách hàng để đánh giá độ phù hợp.",
      );
    }

    const propWhere =
      propertyIds && propertyIds.length > 0
        ? and(inArray(properties.id, propertyIds), isNull(properties.deletedAt))
        : isNull(properties.deletedAt);

    const propRows = await this.dbConn.db
      .select()
      .from(properties)
      .where(propWhere);

    if (propRows.length === 0) {
      return {
        customer: {
          id: customer.id,
          fullName: customer.fullName,
          budgetMinVnd: customer.budgetMinVnd,
          budgetMaxVnd: customer.budgetMaxVnd,
          preferredPropertyType: customer.preferredPropertyType,
          preferredAreaMinSqm: customer.preferredAreaMinSqm,
          preferredAreaMaxSqm: customer.preferredAreaMaxSqm,
          preferredLocation: customer.preferredLocation,
        },
        weights,
        results: [],
      };
    }

    const ids = propRows.map((p) => p.id);
    const [locRows, verRows] = await Promise.all([
      this.dbConn.db
        .select()
        .from(propertyLocations)
        .where(inArray(propertyLocations.propertyId, ids)),
      this.dbConn.db
        .select()
        .from(propertyVerifications)
        .where(
          and(
            inArray(propertyVerifications.propertyId, ids),
            eq(propertyVerifications.verificationGroup, "LEGAL"),
          ),
        ),
    ]);

    const locMap = new Map(locRows.map((l) => [l.propertyId, l]));
    const legalMap = new Map(verRows.map((v) => [v.propertyId, v.status]));

    const results = propRows.map((p) => {
      const loc = locMap.get(p.id);
      return evaluateCustomerFit(
        customer,
        {
          id: p.id,
          code: p.code,
          title: p.title,
          transactionType: p.transactionType,
          propertyTypeCode: p.propertyTypeCode,
          priceVnd: p.priceVnd,
          areaSqm: p.areaSqm,
          verificationStatus: p.verificationStatus,
          province: loc?.province ?? null,
          district: loc?.district ?? null,
          ward: loc?.ward ?? null,
          fullAddress: loc?.fullAddress ?? null,
          legalVerificationStatus: legalMap.get(p.id) ?? null,
        },
        weights,
      );
    });

    // Deterministic sort: no hard conflict first, higher score first, then propertyCode asc
    results.sort((a, b) => {
      if (a.hasHardConflict !== b.hasHardConflict) {
        return a.hasHardConflict ? 1 : -1;
      }
      const sa = a.score ?? -1;
      const sb = b.score ?? -1;
      if (sb !== sa) return sb - sa;
      return a.propertyCode.localeCompare(b.propertyCode);
    });

    return {
      customer: {
        id: customer.id,
        fullName: customer.fullName,
        budgetMinVnd: customer.budgetMinVnd,
        budgetMaxVnd: customer.budgetMaxVnd,
        preferredPropertyType: customer.preferredPropertyType,
        preferredAreaMinSqm: customer.preferredAreaMinSqm,
        preferredAreaMaxSqm: customer.preferredAreaMaxSqm,
        preferredLocation: customer.preferredLocation,
      },
      weights,
      results,
    };
  }
}
