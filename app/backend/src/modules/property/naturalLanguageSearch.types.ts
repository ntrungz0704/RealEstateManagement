import type {
  AvailabilityStatus,
  TransactionType,
  VerificationStatus,
} from "./property.service.js";

export type NaturalLanguageParseStatus =
  "STRUCTURED" | "PARTIAL" | "FALLBACK" | "AMBIGUOUS";

export interface NaturalLanguageFilters {
  transactionType?: TransactionType;
  propertyTypeCode?: string;
  district?: string;
  minPrice?: number;
  maxPrice?: number;
  minArea?: number;
  maxArea?: number;
  availabilityStatus?: AvailabilityStatus;
  verificationStatus?: VerificationStatus;
}

export interface RecognizedTerm {
  sourceText: string;
  filterKey: keyof NaturalLanguageFilters;
  parsedValue: string | number;
  displayLabel: string;
}

export interface NaturalLanguageParseResult {
  originalQuery: string;
  normalizedQuery: string;
  status: NaturalLanguageParseStatus;
  filters: NaturalLanguageFilters;
  recognizedTerms: RecognizedTerm[];
  unrecognizedTerms: string[];
  warnings: string[];
  ftsQuery?: string;
}

export interface PropertyTypeConfigOption {
  code: string;
  displayName: string;
}
