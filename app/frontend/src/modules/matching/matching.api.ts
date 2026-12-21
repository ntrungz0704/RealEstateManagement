export type FitClassification =
  | "RAT_PHU_HOP"
  | "PHU_HOP"
  | "CAN_XEM_XET"
  | "KHONG_PHU_HOP"
  | "CHUA_DU_DU_LIEU";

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

export interface CustomerFitResponse {
  customer: {
    id: string;
    fullName: string;
    budgetMinVnd: number | null;
    budgetMaxVnd: number | null;
    preferredPropertyType: string | null;
    preferredAreaMinSqm: number | null;
    preferredAreaMaxSqm: number | null;
    preferredLocation: string | null;
  };
  weights: {
    price: number;
    location: number;
    area: number;
    propertyType: number;
    legal: number;
  };
  results: CustomerFitResult[];
}

export async function fetchCustomerFitForProperties(
  customerId: string,
  propertyIds?: string[],
): Promise<CustomerFitResponse> {
  const qs =
    propertyIds && propertyIds.length > 0
      ? `?propertyIds=${encodeURIComponent(propertyIds.join(","))}`
      : "";
  const res = await fetch(
    `/api/v1/matching/customers/${encodeURIComponent(customerId)}/properties${qs}`,
    { credentials: "include" },
  );
  if (!res.ok) {
    throw new Error(`Không thể tải điểm phù hợp (HTTP ${res.status}).`);
  }
  const body = (await res.json()) as { data: CustomerFitResponse };
  return body.data;
}
