import { useEffect, useMemo, useState } from "react";
import { PageContainer } from "../../components/layout/PageContainer";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  Eye,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { listSources } from "../source/source.api";
import {
  AVAILABILITY_STATUS_LABELS,
  PropertyApiError,
  TRANSACTION_TYPE_LABELS,
  VERIFICATION_STATUS_LABELS,
  deleteProperty,
  formatVnd,
  listProperties,
  listPropertyTypes,
  type AvailabilityStatus,
  type PropertyProfile,
  type PropertySearchFilters,
  type PropertySortBy,
  type SortOrder,
  type TransactionType,
  type VerificationStatus,
} from "./property.api";
import {
  getPrimaryThumbnailsBatch,
  type PrimaryThumbnailSummary,
} from "./propertyImage.api";
import { ModalPortal } from "../../components/ModalPortal";
import { MarketingPostModal } from "./MarketingPostModal";
import { PropertyImageGalleryModal } from "./PropertyImageGalleryModal";
import { buildPaginationRange } from "./pagination";
import { NaturalLanguageSearchBar } from "./NaturalLanguageSearchBar";
import { PropertyFormDrawer } from "./PropertyFormDrawer";
import { listCustomers } from "../customer/customerApi";
import {
  fetchCustomerFitForProperties,
  type CustomerFitResult,
} from "../matching/matching.api";
import { FitScoreModal } from "../matching/FitScoreModal";
import { fetchMarketingDraftsSummary } from "../marketing/marketing.api";
import { fetchShortlist } from "../shortlist/shortlistApi";
import { ShortlistFolderPopover } from "../shortlist/ShortlistFolderPopover";

interface PropertyListPageProps {
  onSessionExpired: () => void;
}

const SORT_OPTIONS: Array<{
  value: `${PropertySortBy}:${SortOrder}`;
  label: string;
}> = [
  { value: "updatedAt:desc", label: "Mới cập nhật" },
  { value: "createdAt:desc", label: "Mới tạo nhất" },
  { value: "priceVnd:asc", label: "Giá thấp đến cao" },
  { value: "priceVnd:desc", label: "Giá cao đến thấp" },
  { value: "areaSqm:asc", label: "Diện tích nhỏ đến lớn" },
  { value: "areaSqm:desc", label: "Diện tích lớn đến nhỏ" },
  { value: "title:asc", label: "Tiêu đề (A-Z)" },
];

function parsePositiveInt(val: string | null): number | undefined {
  if (!val) return undefined;
  const num = Number(val);
  return Number.isInteger(num) && num >= 0 ? num : undefined;
}

function parsePositiveFloat(val: string | null): number | undefined {
  if (!val) return undefined;
  const num = Number(val);
  return Number.isFinite(num) && num > 0 ? num : undefined;
}

export type ColumnKey =
  | "code"
  | "title"
  | "price"
  | "unitPrice"
  | "area"
  | "ward"
  | "province"
  | "contact"
  | "transactionType"
  | "propertyType"
  | "availability"
  | "source"
  | "fitScore"
  | "marketingContent"
  | "images";

export const COLUMN_DEFS: Array<{
  key: ColumnKey;
  label: string;
  defaultOn: boolean;
  required?: boolean;
}> = [
  { key: "code", label: "Mã BĐS", defaultOn: true, required: true },
  { key: "title", label: "Tiêu đề / Địa chỉ", defaultOn: true, required: true },
  { key: "price", label: "Giá chào", defaultOn: true },
  { key: "unitPrice", label: "Giá / m²", defaultOn: true },
  { key: "area", label: "Diện tích", defaultOn: true },
  { key: "ward", label: "Phường / Xã", defaultOn: true },
  { key: "contact", label: "Đầu chủ / Zalo", defaultOn: true },
  { key: "availability", label: "Khả dụng", defaultOn: true },
  { key: "province", label: "Tỉnh / TP", defaultOn: false },
  { key: "source", label: "Nguồn & Xác minh", defaultOn: false },
  { key: "transactionType", label: "Giao dịch", defaultOn: false },
  { key: "propertyType", label: "Loại hình", defaultOn: false },
  { key: "fitScore", label: "Độ phù hợp", defaultOn: false },
  { key: "marketingContent", label: "Nội dung đăng tin", defaultOn: false },
  { key: "images", label: "Hình ảnh", defaultOn: false },
];

export const REQUIRED_COLUMN_KEYS: ReadonlySet<ColumnKey> = new Set(
  COLUMN_DEFS.filter((c) => c.required).map((c) => c.key),
);

export const DEFAULT_VISIBLE_COLUMNS: Record<ColumnKey, boolean> =
  COLUMN_DEFS.reduce(
    (acc, col) => {
      acc[col.key] = col.defaultOn;
      return acc;
    },
    {} as Record<ColumnKey, boolean>,
  );

export const COLUMNS_STORAGE_KEY = "rem_property_table_columns_v2";
export const COLUMNS_STORAGE_VERSION = 2;

interface StoredColumnsPayload {
  version: number;
  columns: Partial<Record<ColumnKey, boolean>>;
}

function enforceRequiredColumns(
  cols: Record<ColumnKey, boolean>,
): Record<ColumnKey, boolean> {
  const next = { ...cols };
  for (const key of REQUIRED_COLUMN_KEYS) {
    next[key] = true;
  }
  return next;
}

export function loadSavedColumns(): Record<ColumnKey, boolean> {
  try {
    const raw = window.localStorage.getItem(COLUMNS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_VISIBLE_COLUMNS };
    const parsed = JSON.parse(raw) as unknown;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      (parsed as StoredColumnsPayload).version !== COLUMNS_STORAGE_VERSION ||
      !(parsed as StoredColumnsPayload).columns ||
      typeof (parsed as StoredColumnsPayload).columns !== "object"
    ) {
      return { ...DEFAULT_VISIBLE_COLUMNS };
    }
    const storedCols = (parsed as StoredColumnsPayload).columns;
    const merged: Record<ColumnKey, boolean> = { ...DEFAULT_VISIBLE_COLUMNS };
    for (const def of COLUMN_DEFS) {
      if (typeof storedCols[def.key] === "boolean") {
        merged[def.key] = storedCols[def.key] as boolean;
      }
    }
    return enforceRequiredColumns(merged);
  } catch {
    return { ...DEFAULT_VISIBLE_COLUMNS };
  }
}

function persistColumns(columns: Record<ColumnKey, boolean>): void {
  try {
    const payload: StoredColumnsPayload = {
      version: COLUMNS_STORAGE_VERSION,
      columns: enforceRequiredColumns(columns),
    };
    window.localStorage.setItem(COLUMNS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

function formatPriceShort(priceVnd: number | null): string {
  if (priceVnd === null || !Number.isFinite(priceVnd)) return "—";
  if (priceVnd >= 1_000_000_000) {
    const ty = priceVnd / 1_000_000_000;
    return `${Number(ty.toFixed(2))} tỷ`;
  }
  if (priceVnd >= 1_000_000) {
    const tr = priceVnd / 1_000_000;
    return `${Number(tr.toFixed(1))} tr`;
  }
  return formatVnd(priceVnd);
}

function formatUnitPriceShort(unitPricePerSqm: number | null): string {
  if (unitPricePerSqm === null || !Number.isFinite(unitPricePerSqm)) return "—";
  if (unitPricePerSqm >= 1_000_000) {
    const tr = unitPricePerSqm / 1_000_000;
    return `${Number(tr.toFixed(1))} tr/m²`;
  }
  return `${Math.round(unitPricePerSqm).toLocaleString("vi-VN")} đ/m²`;
}

function normalizeAddressParts(
  parts: Array<string | null | undefined>,
): string {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of parts) {
    if (!raw) continue;
    for (const seg of raw.split(",")) {
      const cleaned = seg.trim();
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (key === "undefined" || key === "null") continue;
      if (!seen.has(key)) {
        seen.add(key);
        result.push(cleaned);
      }
    }
  }
  return result.join(", ");
}

function extractAdminLevels(loc: PropertyProfile["location"]): {
  ward: string | null;
  district: string | null;
  province: string | null;
} {
  if (!loc) return { ward: null, district: null, province: null };
  let ward = loc.ward?.trim() || null;
  let district = loc.district?.trim() || null;
  let province = loc.province?.trim() || null;

  // If district contains comma-separated parts (e.g. "Bình Hưng Hòa, TP Hồ Chí Minh"), split cleanly
  if (district && district.includes(",")) {
    const parts = district
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const last = parts[parts.length - 1] ?? "";
    if (!province && /^(tp\.?\s*|thành phố|tỉnh)\b/i.test(last)) {
      province = last;
      parts.pop();
    }
    const remaining = parts.filter(
      (p) => !ward || p.toLowerCase() !== ward.toLowerCase(),
    );
    district = remaining.length > 0 ? remaining.join(", ") : null;
  }

  // Deduplicate if district equals ward or province
  if (district && ward && district.toLowerCase() === ward.toLowerCase()) {
    district = null;
  }
  if (district && province && district.toLowerCase() === province.toLowerCase()) {
    district = null;
  }
  if (ward && province && ward.toLowerCase() === province.toLowerCase()) {
    ward = null;
  }

  return { ward, district, province };
}

function getCustomFieldValue(
  prop: PropertyProfile,
  key: string,
): string | null {
  const found = prop.customFields?.find((f) => f.fieldKey === key);
  const val = found?.fieldValue?.trim();
  return val && val.length > 0 ? val : null;
}

function parseOwnerContact(raw: string | null): {
  name: string | null;
  phone: string | null;
} {
  if (!raw) return { name: null, phone: null };
  const phoneMatch = raw.match(/(0[35789]\d{8})/);
  const phone = phoneMatch?.[1] ?? null;
  const name = raw
    .replace(/(0[35789]\d{8})/, "")
    .replace(/[-–|,]+$/g, "")
    .trim();
  return { name: name || null, phone };
}

export function PropertyListPage({ onSessionExpired }: PropertyListPageProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const filters: PropertySearchFilters = useMemo(() => {
    const pageRaw = Number(searchParams.get("page") ?? "1");
    const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1;
    return {
      keyword: searchParams.get("keyword") ?? undefined,
      ftsQuery: searchParams.get("ftsQuery") ?? undefined,
      transactionType:
        (searchParams.get("transactionType") as TransactionType) || undefined,
      propertyTypeCode: searchParams.get("propertyTypeCode") || undefined,
      province: searchParams.get("province") || undefined,
      district: searchParams.get("district") || undefined,
      minPrice: parsePositiveInt(searchParams.get("minPrice")),
      maxPrice: parsePositiveInt(searchParams.get("maxPrice")),
      minArea: parsePositiveFloat(searchParams.get("minArea")),
      maxArea: parsePositiveFloat(searchParams.get("maxArea")),
      availabilityStatus:
        (searchParams.get("availabilityStatus") as AvailabilityStatus) ||
        undefined,
      verificationStatus:
        (searchParams.get("verificationStatus") as VerificationStatus) ||
        undefined,
      sourceId: searchParams.get("sourceId") || undefined,
      sortBy: (searchParams.get("sortBy") as PropertySortBy) || "updatedAt",
      sortOrder: (searchParams.get("sortOrder") as SortOrder) || "desc",
      page,
      pageSize: 12,
    };
  }, [searchParams]);

  const [wardInput, setWardInput] = useState(filters.district ?? "");
  useEffect(() => {
    setWardInput(filters.district ?? "");
  }, [filters.district]);

  useEffect(() => {
    const trimmed = wardInput.trim();
    const current = (filters.district ?? "").trim();
    if (trimmed === current) return;
    const timer = setTimeout(() => {
      updateFilterParam({ district: trimmed || undefined });
    }, 250);
    return () => clearTimeout(timer);
  }, [wardInput]);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingProperty, setEditingProperty] =
    useState<PropertyProfile | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [showColumnMenu, setShowColumnMenu] = useState(false);
  const [marketingProp, setMarketingProp] = useState<PropertyProfile | null>(
    null,
  );
  const [galleryProp, setGalleryProp] = useState<PropertyProfile | null>(null);
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportIncludePii, setExportIncludePii] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("");
  const [sortByFitScore, setSortByFitScore] = useState(false);
  const [activeFitResult, setActiveFitResult] =
    useState<CustomerFitResult | null>(null);
  const [visibleColumns, setVisibleColumns] =
    useState<Record<ColumnKey, boolean>>(loadSavedColumns);
  const [thumbnailsMap, setThumbnailsMap] = useState<
    Record<string, PrimaryThumbnailSummary>
  >({});
  const [brokenThumbs, setBrokenThumbs] = useState<Set<string>>(new Set());

  const toggleColumn = (key: ColumnKey) => {
    if (REQUIRED_COLUMN_KEYS.has(key)) return;
    setVisibleColumns((prev) => {
      const next = enforceRequiredColumns({ ...prev, [key]: !prev[key] });
      persistColumns(next);
      return next;
    });
  };

  const resetColumns = () => {
    const defaults = { ...DEFAULT_VISIBLE_COLUMNS };
    setVisibleColumns(defaults);
    persistColumns(defaults);
  };

  const visibleColCount = Object.values(visibleColumns).filter(Boolean).length;

  const listQuery = useQuery({
    queryKey: ["properties", filters],
    queryFn: () => listProperties(filters),
  });

  const typesQuery = useQuery({
    queryKey: ["property-types"],
    queryFn: listPropertyTypes,
  });

  const sourcesQuery = useQuery({
    queryKey: ["sources-for-filter"],
    queryFn: listSources,
  });

  const customersQuery = useQuery({
    queryKey: ["customers-for-matching"],
    queryFn: () => listCustomers({ page: 1, pageSize: 100 }),
  });

  const rawPageItems = listQuery.data?.items ?? [];
  const pagePropertyIds = useMemo(
    () => rawPageItems.map((p) => p.id),
    [rawPageItems],
  );

  const fitQuery = useQuery({
    queryKey: ["customer-fit", selectedCustomerId, pagePropertyIds],
    queryFn: () =>
      fetchCustomerFitForProperties(selectedCustomerId, pagePropertyIds),
    enabled: Boolean(selectedCustomerId) && pagePropertyIds.length > 0,
  });

  const draftsSummaryQuery = useQuery({
    queryKey: ["marketing-drafts-summary", pagePropertyIds],
    queryFn: () => fetchMarketingDraftsSummary(pagePropertyIds),
    enabled: pagePropertyIds.length > 0,
  });

  const shortlistQuery = useQuery({
    queryKey: ["shortlist"],
    queryFn: fetchShortlist,
  });

  const shortlistedIds = useMemo(
    () => new Set((shortlistQuery.data ?? []).map((s) => s.propertyId)),
    [shortlistQuery.data],
  );

  const fitMap = useMemo(() => {
    const map = new Map<string, CustomerFitResult>();
    for (const r of fitQuery.data?.results ?? []) {
      map.set(r.propertyId, r);
    }
    return map;
  }, [fitQuery.data]);

  const selectedCustomerName = useMemo(() => {
    const found = (customersQuery.data?.items ?? []).find(
      (c) => c.id === selectedCustomerId,
    );
    return found?.fullName ?? "";
  }, [customersQuery.data, selectedCustomerId]);

  const showFitScoreCol = Boolean(selectedCustomerId) || visibleColumns.fitScore;

  useEffect(() => {
    const err = listQuery.error;
    if (
      err &&
      ((err instanceof PropertyApiError && err.status === 401) ||
        (err instanceof Error &&
          (err.message.includes("401") ||
            err.message.toLowerCase().includes("phiên"))))
    ) {
      onSessionExpired();
    }
  }, [listQuery.error, onSessionExpired]);

  const updateFilterParam = (
    updates: Record<string, string | undefined>,
    resetPage = true,
  ) => {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(updates)) {
      if (v === undefined || v.trim() === "") {
        next.delete(k);
      } else {
        next.set(k, v.trim());
      }
    }
    if (resetPage) {
      next.delete("page");
    }
    setSearchParams(next);
  };

  const clearAllFilters = () => {
    setWardInput("");
    setSearchParams(new URLSearchParams());
  };

  const propertyTypes = typesQuery.data ?? [];
  const sources = sourcesQuery.data ?? [];
  const typeLabelMap = new Map(
    propertyTypes.map((t) => [t.code, t.displayName]),
  );
  const sourceLabelMap = new Map(sources.map((s) => [s.id, s.name]));

  const activeChips: Array<{ key: string; label: string }> = [];
  if (filters.keyword)
    activeChips.push({
      key: "keyword",
      label: `Từ khóa: "${filters.keyword}"`,
    });
  if (filters.ftsQuery)
    activeChips.push({
      key: "ftsQuery",
      label: `Toàn văn (FTS5): "${filters.ftsQuery}"`,
    });
  if (filters.transactionType)
    activeChips.push({
      key: "transactionType",
      label: `Giao dịch: ${TRANSACTION_TYPE_LABELS[filters.transactionType]}`,
    });
  if (filters.propertyTypeCode)
    activeChips.push({
      key: "propertyTypeCode",
      label: `Loại hình: ${typeLabelMap.get(filters.propertyTypeCode) ?? filters.propertyTypeCode}`,
    });
  if (filters.province)
    activeChips.push({
      key: "province",
      label: `Tỉnh/TP: ${filters.province}`,
    });
  if (filters.district)
    activeChips.push({
      key: "district",
      label: `Phường/Xã: ${filters.district}`,
    });
  if (filters.minPrice !== undefined)
    activeChips.push({
      key: "minPrice",
      label: `Giá từ: ${formatVnd(filters.minPrice)}`,
    });
  if (filters.maxPrice !== undefined)
    activeChips.push({
      key: "maxPrice",
      label: `Giá đến: ${formatVnd(filters.maxPrice)}`,
    });
  if (filters.minArea !== undefined)
    activeChips.push({ key: "minArea", label: `DT từ: ${filters.minArea} m²` });
  if (filters.maxArea !== undefined)
    activeChips.push({
      key: "maxArea",
      label: `DT đến: ${filters.maxArea} m²`,
    });
  if (filters.availabilityStatus)
    activeChips.push({
      key: "availabilityStatus",
      label: `Khả dụng: ${AVAILABILITY_STATUS_LABELS[filters.availabilityStatus]}`,
    });
  if (filters.verificationStatus)
    activeChips.push({
      key: "verificationStatus",
      label: `Xác minh: ${VERIFICATION_STATUS_LABELS[filters.verificationStatus]}`,
    });
  if (filters.sourceId)
    activeChips.push({
      key: "sourceId",
      label: `Nguồn: ${sourceLabelMap.get(filters.sourceId) ?? filters.sourceId}`,
    });

  const handleDelete = async (prop: PropertyProfile) => {
    if (
      !window.confirm(
        `Bạn có chắc chắn muốn xóa bất động sản "${prop.code} - ${prop.title}"?`,
      )
    ) {
      return;
    }
    setDeleteError(null);
    try {
      await deleteProperty(prop.id);
      await queryClient.invalidateQueries({ queryKey: ["properties"] });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Xóa thất bại.";
      if (msg.includes("401") || msg.toLowerCase().includes("phiên")) {
        onSessionExpired();
        return;
      }
      setDeleteError(msg);
    }
  };

  const items = useMemo(() => {
    const base = listQuery.data?.items ?? [];
    if (!selectedCustomerId || !sortByFitScore) return base;
    return [...base].sort((a, b) => {
      const fa = fitMap.get(a.id);
      const fb = fitMap.get(b.id);
      if ((fa?.hasHardConflict ?? false) !== (fb?.hasHardConflict ?? false)) {
        return fa?.hasHardConflict ? 1 : -1;
      }
      return (fb?.score ?? -1) - (fa?.score ?? -1);
    });
  }, [listQuery.data?.items, selectedCustomerId, sortByFitScore, fitMap]);
  const pagination = listQuery.data?.pagination;
  const total = pagination?.total ?? 0;
  const totalPages = pagination?.totalPages ?? 1;
  const page = pagination?.page ?? filters.page ?? 1;

  // Batch-load eligible primary thumbnails for current page (single request, zero N+1)
  const pagePropertyIdsKey = items.map((p) => p.id).join(",");
  useEffect(() => {
    const ids = items.map((p) => p.id);
    if (ids.length === 0) return;
    let cancelled = false;
    getPrimaryThumbnailsBatch(ids)
      .then((map) => {
        if (!cancelled) setThumbnailsMap(map);
      })
      .catch(() => {
        // Non-blocking: neutral placeholder remains visible
      });
    return () => {
      cancelled = true;
    };
  }, [pagePropertyIdsKey]);

  const [exportingExcel, setExportingExcel] = useState(false);

  async function handleExportExcel(includePii: boolean) {
    if (exportingExcel) return;
    setExportingExcel(true);
    try {
      const params = new URLSearchParams();
      if (includePii) {
        params.set("includePii", "true");
        params.set("piiConfirmed", "true");
      }
      if (filters.keyword) params.set("keyword", filters.keyword);
      if (filters.ftsQuery) params.set("ftsQuery", filters.ftsQuery);
      if (filters.transactionType)
        params.set("transactionType", filters.transactionType);
      if (filters.propertyTypeCode)
        params.set("propertyTypeCode", filters.propertyTypeCode);
      if (filters.availabilityStatus)
        params.set("availabilityStatus", filters.availabilityStatus);
      if (filters.verificationStatus)
        params.set("verificationStatus", filters.verificationStatus);
      if (filters.sourceId) params.set("sourceId", filters.sourceId);
      if (filters.district) params.set("district", filters.district);
      if (filters.minPrice !== undefined)
        params.set("minPrice", String(filters.minPrice));
      if (filters.maxPrice !== undefined)
        params.set("maxPrice", String(filters.maxPrice));
      if (filters.minArea !== undefined)
        params.set("minArea", String(filters.minArea));
      if (filters.maxArea !== undefined)
        params.set("maxArea", String(filters.maxArea));
      if (filters.sortBy) params.set("sortBy", filters.sortBy);
      if (filters.sortOrder) params.set("sortOrder", filters.sortOrder);

      const response = await fetch(
        `/api/v1/properties/export-excel?${params.toString()}`,
        { credentials: "include" },
      );
      if (!response.ok) {
        throw new Error(`Xuất Excel thất bại (${response.status}).`);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `kho-bds-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setExportingExcel(false);
    }
  }

  return (
    <PageContainer>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Kho BĐS
            </h1>
            <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
              {total.toLocaleString("vi-VN")} bất động sản
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Chọn khách hàng để đánh giá độ phù hợp"
              value={selectedCustomerId}
              onChange={(e) => {
                setSelectedCustomerId(e.target.value);
                if (!e.target.value) setSortByFitScore(false);
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="">Độ phù hợp: Chưa chọn khách hàng</option>
              {(customersQuery.data?.items ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  KH: {c.fullName}
                </option>
              ))}
            </select>
            {selectedCustomerId && (
              <button
                type="button"
                onClick={() => setSortByFitScore((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                  sortByFitScore
                    ? "border-blue-500 bg-blue-50 text-blue-700"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                Sắp xếp theo Độ phù hợp
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowColumnMenu((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                showColumnMenu
                  ? "border-blue-500 bg-blue-50 text-blue-700"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" />
              Cột ({visibleColCount}/{COLUMN_DEFS.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setExportIncludePii(false);
                setShowExportModal(true);
              }}
              disabled={exportingExcel || total === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
              title="Xuất danh sách BĐS theo bộ lọc hiện tại ra file Excel (.xlsx)"
            >
              <Download className="h-3.5 w-3.5" />
              {exportingExcel ? "Đang xuất..." : "Xuất Excel"}
            </button>
            <button
              type="button"
              onClick={() => navigate("/collection/import")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Nhập Excel / CSV
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingProperty(null);
                setDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Thêm bất động sản
            </button>
          </div>
        </div>

        {showColumnMenu && (
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">
                Tùy chỉnh cột hiển thị trong bảng
              </span>
              <button
                type="button"
                onClick={resetColumns}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                Khôi phục mặc định
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {COLUMN_DEFS.map((col) => (
                <label
                  key={col.key}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    col.required
                      ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600"
                      : visibleColumns[col.key]
                        ? "cursor-pointer border-blue-200 bg-blue-50 text-blue-800"
                        : "cursor-pointer border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={visibleColumns[col.key]}
                    disabled={Boolean(col.required)}
                    onChange={() => toggleColumn(col.key)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
                  />
                  {col.label}
                  {col.required && (
                    <span className="text-[10px] font-normal text-slate-400">
                      (Bắt buộc)
                    </span>
                  )}
                </label>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
          <NaturalLanguageSearchBar
            embedded
            onSessionExpired={onSessionExpired}
            sortSlot={
              <select
                aria-label="Sắp xếp"
                value={`${filters.sortBy ?? "updatedAt"}:${filters.sortOrder ?? "desc"}`}
                onChange={(e) => {
                  const [sortBy, sortOrder] = e.target.value.split(":");
                  updateFilterParam({ sortBy, sortOrder }, false);
                }}
                className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            }
            onConfirmSearch={(nlFilters, ftsQuery) => {
              const next = new URLSearchParams();
              if (nlFilters.transactionType)
                next.set("transactionType", nlFilters.transactionType);
              if (nlFilters.propertyTypeCode)
                next.set("propertyTypeCode", nlFilters.propertyTypeCode);
              if (nlFilters.district) next.set("district", nlFilters.district);
              if (nlFilters.minPrice !== undefined)
                next.set("minPrice", String(nlFilters.minPrice));
              if (nlFilters.maxPrice !== undefined)
                next.set("maxPrice", String(nlFilters.maxPrice));
              if (nlFilters.minArea !== undefined)
                next.set("minArea", String(nlFilters.minArea));
              if (nlFilters.maxArea !== undefined)
                next.set("maxArea", String(nlFilters.maxArea));
              if (nlFilters.availabilityStatus)
                next.set("availabilityStatus", nlFilters.availabilityStatus);
              if (nlFilters.verificationStatus)
                next.set("verificationStatus", nlFilters.verificationStatus);
              if (ftsQuery) next.set("ftsQuery", ftsQuery);
              setSearchParams(next);
            }}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select
              aria-label="Lọc loại giao dịch"
              value={filters.transactionType ?? ""}
              onChange={(e) =>
                updateFilterParam({ transactionType: e.target.value })
              }
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
            >
              <option value="">Tất cả giao dịch</option>
              {(Object.keys(TRANSACTION_TYPE_LABELS) as TransactionType[]).map(
                (k) => (
                  <option key={k} value={k}>
                    {TRANSACTION_TYPE_LABELS[k]}
                  </option>
                ),
              )}
            </select>

            <select
              aria-label="Lọc loại hình BĐS"
              value={filters.propertyTypeCode ?? ""}
              onChange={(e) =>
                updateFilterParam({ propertyTypeCode: e.target.value })
              }
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
            >
              <option value="">Tất cả loại hình</option>
              {propertyTypes.map((t) => (
                <option key={t.code} value={t.code}>
                  {t.displayName}
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc trạng thái khả dụng"
              value={filters.availabilityStatus ?? ""}
              onChange={(e) =>
                updateFilterParam({ availabilityStatus: e.target.value })
              }
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
            >
              <option value="">Tất cả khả dụng</option>
              {(
                Object.keys(AVAILABILITY_STATUS_LABELS) as AvailabilityStatus[]
              ).map((k) => (
                <option key={k} value={k}>
                  {AVAILABILITY_STATUS_LABELS[k]}
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc trạng thái xác minh"
              value={filters.verificationStatus ?? ""}
              onChange={(e) =>
                updateFilterParam({ verificationStatus: e.target.value })
              }
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
            >
              <option value="">Tất cả xác minh</option>
              {(
                Object.keys(VERIFICATION_STATUS_LABELS) as VerificationStatus[]
              ).map((k) => (
                <option key={k} value={k}>
                  {VERIFICATION_STATUS_LABELS[k]}
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc nguồn hàng"
              value={filters.sourceId ?? ""}
              onChange={(e) => updateFilterParam({ sourceId: e.target.value })}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
            >
              <option value="">Tất cả nguồn hàng</option>
              {sources.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <input
              type="text"
              aria-label="Lọc phường/xã"
              value={wardInput}
              onChange={(e) => setWardInput(e.target.value)}
              placeholder="Phường / Xã..."
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />

            <div className="flex gap-2">
              <input
                type="number"
                min={0}
                aria-label="Giá từ (VND)"
                value={filters.minPrice ?? ""}
                onChange={(e) =>
                  updateFilterParam({ minPrice: e.target.value })
                }
                placeholder="Giá từ (VND)"
                className="w-1/2 rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
              />
              <input
                type="number"
                min={0}
                aria-label="Giá đến (VND)"
                value={filters.maxPrice ?? ""}
                onChange={(e) =>
                  updateFilterParam({ maxPrice: e.target.value })
                }
                placeholder="Giá đến"
                className="w-1/2 rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>

            <div className="flex gap-2">
              <input
                type="number"
                min={0}
                step="0.1"
                aria-label="Diện tích từ (m²)"
                value={filters.minArea ?? ""}
                onChange={(e) => updateFilterParam({ minArea: e.target.value })}
                placeholder="DT từ (m²)"
                className="w-1/2 rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
              />
              <input
                type="number"
                min={0}
                step="0.1"
                aria-label="Diện tích đến (m²)"
                value={filters.maxArea ?? ""}
                onChange={(e) => updateFilterParam({ maxArea: e.target.value })}
                placeholder="DT đến"
                className="w-1/2 rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Lọc nhanh:
            </span>
            {[
              {
                label: "Đang bán",
                active: filters.availabilityStatus === "FOR_SALE",
                onClick: () =>
                  updateFilterParam({
                    availabilityStatus:
                      filters.availabilityStatus === "FOR_SALE"
                        ? undefined
                        : "FOR_SALE",
                  }),
              },
              {
                label: "Cho thuê",
                active: filters.transactionType === "RENT",
                onClick: () =>
                  updateFilterParam({
                    transactionType:
                      filters.transactionType === "RENT" ? undefined : "RENT",
                  }),
              },
              {
                label: "Đã xác minh",
                active: filters.verificationStatus === "VERIFIED",
                onClick: () =>
                  updateFilterParam({
                    verificationStatus:
                      filters.verificationStatus === "VERIFIED"
                        ? undefined
                        : "VERIFIED",
                  }),
              },
              {
                label: "Giá < 5 tỷ",
                active:
                  filters.minPrice === undefined &&
                  filters.maxPrice === 5_000_000_000,
                onClick: () =>
                  updateFilterParam(
                    filters.minPrice === undefined &&
                      filters.maxPrice === 5_000_000_000
                      ? { minPrice: undefined, maxPrice: undefined }
                      : { minPrice: undefined, maxPrice: "5000000000" },
                  ),
              },
              {
                label: "5 – 10 tỷ",
                active:
                  filters.minPrice === 5_000_000_000 &&
                  filters.maxPrice === 10_000_000_000,
                onClick: () =>
                  updateFilterParam(
                    filters.minPrice === 5_000_000_000 &&
                      filters.maxPrice === 10_000_000_000
                      ? { minPrice: undefined, maxPrice: undefined }
                      : { minPrice: "5000000000", maxPrice: "10000000000" },
                  ),
              },
              {
                label: "10 – 20 tỷ",
                active:
                  filters.minPrice === 10_000_000_000 &&
                  filters.maxPrice === 20_000_000_000,
                onClick: () =>
                  updateFilterParam(
                    filters.minPrice === 10_000_000_000 &&
                      filters.maxPrice === 20_000_000_000
                      ? { minPrice: undefined, maxPrice: undefined }
                      : { minPrice: "10000000000", maxPrice: "20000000000" },
                  ),
              },
              {
                label: "> 20 tỷ",
                active:
                  filters.minPrice === 20_000_000_000 &&
                  filters.maxPrice === undefined,
                onClick: () =>
                  updateFilterParam(
                    filters.minPrice === 20_000_000_000 &&
                      filters.maxPrice === undefined
                      ? { minPrice: undefined, maxPrice: undefined }
                      : { minPrice: "20000000000", maxPrice: undefined },
                  ),
              },
              {
                label: "DT ≥ 40 m²",
                active: filters.minArea === 40 && filters.maxArea === undefined,
                onClick: () =>
                  updateFilterParam(
                    filters.minArea === 40 && filters.maxArea === undefined
                      ? { minArea: undefined }
                      : { minArea: "40", maxArea: undefined },
                  ),
              },
              {
                label: "DT ≥ 60 m²",
                active: filters.minArea === 60 && filters.maxArea === undefined,
                onClick: () =>
                  updateFilterParam(
                    filters.minArea === 60 && filters.maxArea === undefined
                      ? { minArea: undefined }
                      : { minArea: "60", maxArea: undefined },
                  ),
              },
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={chip.onClick}
                className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                  chip.active
                    ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100"
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          {activeChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
              {activeChips.map((chip) => (
                <span
                  key={chip.key}
                  className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                >
                  {chip.label}
                  <button
                    type="button"
                    aria-label={`Xóa bộ lọc ${chip.label}`}
                    onClick={() => updateFilterParam({ [chip.key]: undefined })}
                    className="rounded-full p-0.5 hover:bg-slate-200"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-xs font-medium text-red-600 hover:underline"
              >
                Xóa bộ lọc
              </button>
            </div>
          )}
        </div>

        {deleteError && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {deleteError}
          </div>
        )}

        {listQuery.isLoading && (
          <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Đang tải danh sách bất động sản...
          </div>
        )}

        {!listQuery.isLoading && listQuery.isError && (
          <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <span>
              {listQuery.error instanceof Error
                ? listQuery.error.message
                : "Không thể tải danh sách BĐS."}
            </span>
            <button
              type="button"
              onClick={() => void listQuery.refetch()}
              className="inline-flex items-center gap-1 rounded-md border border-red-300 bg-white px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Thử lại
            </button>
          </div>
        )}

        {!listQuery.isLoading && !listQuery.isError && items.length === 0 && (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white p-12 text-center">
            <Building2 className="mx-auto h-10 w-10 text-slate-400" />
            <h3 className="mt-3 text-sm font-semibold text-slate-900">
              {activeChips.length > 0
                ? "Không tìm thấy bất động sản phù hợp"
                : "Chưa có bất động sản nào"}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {activeChips.length > 0
                ? "Hãy thử điều chỉnh hoặc xóa bớt bộ lọc."
                : "Bắt đầu bằng cách thêm hồ sơ bất động sản đầu tiên."}
            </p>
          </div>
        )}

        {!listQuery.isLoading && !listQuery.isError && items.length > 0 && (
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    {visibleColumns.code && (
                      <th className="whitespace-nowrap px-2.5 py-2.5">Mã</th>
                    )}
                    {visibleColumns.title && (
                      <th className="px-2.5 py-2.5">Tiêu đề / Địa chỉ</th>
                    )}
                    {visibleColumns.price && (
                      <th className="whitespace-nowrap px-2.5 py-2.5">Giá chào</th>
                    )}
                    {visibleColumns.unitPrice && (
                      <th className="whitespace-nowrap px-2.5 py-2.5">Giá / m²</th>
                    )}
                    {visibleColumns.area && (
                      <th className="whitespace-nowrap px-2.5 py-2.5">Diện tích</th>
                    )}
                    {visibleColumns.ward && (
                      <th className="whitespace-nowrap px-2.5 py-2.5">
                        Phường / Xã
                      </th>
                    )}
                    {visibleColumns.province && (
                      <th className="whitespace-nowrap px-2.5 py-2.5">
                        Tỉnh / TP
                      </th>
                    )}
                    {visibleColumns.contact && (
                      <th className="whitespace-nowrap px-2.5 py-2.5">
                        Đầu chủ / Zalo
                      </th>
                    )}
                    {visibleColumns.transactionType && (
                      <th className="whitespace-nowrap px-2.5 py-2.5">Giao dịch</th>
                    )}
                    {visibleColumns.propertyType && (
                      <th className="whitespace-nowrap px-2.5 py-2.5">Loại hình</th>
                    )}
                    {visibleColumns.availability && (
                      <th className="whitespace-nowrap px-2.5 py-2.5">Khả dụng</th>
                    )}
                    {visibleColumns.source && (
                      <th className="whitespace-nowrap px-2.5 py-2.5">
                        Nguồn & Xác minh
                      </th>
                    )}
                    {showFitScoreCol && (
                      <th className="whitespace-nowrap px-2.5 py-2.5">
                        Độ phù hợp
                      </th>
                    )}
                    {visibleColumns.marketingContent && (
                      <th className="whitespace-nowrap px-2.5 py-2.5">
                        Nội dung đăng tin
                      </th>
                    )}
                    {visibleColumns.images && (
                      <th className="whitespace-nowrap px-2.5 py-2.5">
                        Hình ảnh
                      </th>
                    )}
                    <th className="whitespace-nowrap bg-slate-50 px-2.5 py-2.5 text-right lg:sticky lg:right-0 lg:shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.06)]">
                      Thao tác
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((prop) => {
                    const sourceName = prop.sourceId
                      ? sourceLabelMap.get(prop.sourceId)
                      : null;
                    const fullAddressLine = normalizeAddressParts([
                      prop.location?.fullAddress,
                      prop.location?.street,
                      prop.location?.ward,
                      prop.location?.district,
                      prop.location?.province,
                    ]);

                    const frontage = getCustomFieldValue(prop, "frontage_m");
                    const floors = getCustomFieldValue(prop, "floors");
                    const commission = getCustomFieldValue(
                      prop,
                      "commission_info",
                    );
                    const specChips = [
                      frontage ? `MT ${frontage}m` : null,
                      floors ? `${floors} tầng` : null,
                      commission ? `HH ${commission}` : null,
                    ].filter((v): v is string => Boolean(v));

                    const ownerContact = parseOwnerContact(
                      getCustomFieldValue(prop, "owner_manager_info"),
                    );
                    const adminLevels = extractAdminLevels(prop.location);

                    return (
                      <tr key={prop.id} className="hover:bg-slate-50/80">
                        {visibleColumns.code && (
                          <td className="whitespace-nowrap px-2.5 py-2 font-mono text-xs font-semibold text-slate-700">
                            {prop.code}
                          </td>
                        )}
                        {visibleColumns.title && (
                          <td className="min-w-[260px] max-w-[350px] px-2.5 py-2.5">
                            <div className="flex items-start gap-2.5">
                              <div className="h-10 w-10 shrink-0 overflow-hidden rounded border border-slate-200 bg-slate-100">
                                {thumbnailsMap[prop.id]?.thumbnailUrl &&
                                !brokenThumbs.has(prop.id) ? (
                                  <img
                                    src={thumbnailsMap[prop.id]?.thumbnailUrl ?? undefined}
                                    alt={prop.title}
                                    loading="lazy"
                                    onError={() =>
                                      setBrokenThumbs((prev) =>
                                        new Set(prev).add(prop.id),
                                      )
                                    }
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center text-[10px] font-medium text-slate-400">
                                    BĐS
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      navigate(`/properties/${prop.id}`, {
                                        state: {
                                          returnTo: `${location.pathname}${location.search}`,
                                        },
                                      })
                                    }
                                    className="block max-w-full truncate text-left text-[15px] font-semibold text-slate-900 hover:text-blue-600 hover:underline"
                                    title={prop.title}
                                  >
                                    {prop.title}
                                  </button>
                                  {shortlistedIds.has(prop.id) && (
                                    <span
                                      className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700"
                                      title="BĐS đang có trong Shortlist"
                                    >
                                      <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-500" />
                                      Shortlist
                                    </span>
                                  )}
                                </div>
                            {fullAddressLine &&
                              fullAddressLine.toLowerCase() !==
                                prop.title.trim().toLowerCase() && (
                                <p
                                  className="mt-0.5 line-clamp-1 text-xs text-slate-500"
                                  title={fullAddressLine}
                                >
                                  {fullAddressLine}
                                </p>
                              )}
                            {specChips.length > 0 && (
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {specChips.map((chip) => (
                                  <span
                                    key={chip}
                                    className="inline-flex rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600"
                                  >
                                    {chip}
                                  </span>
                                ))}
                              </div>
                            )}
                              </div>
                            </div>
                          </td>
                        )}
                        {visibleColumns.price && (
                          <td
                            className="whitespace-nowrap px-2.5 py-2 font-bold tabular-nums text-slate-900"
                            title={formatVnd(prop.priceVnd)}
                          >
                            {formatPriceShort(prop.priceVnd)}
                          </td>
                        )}
                        {visibleColumns.unitPrice && (
                          <td className="whitespace-nowrap px-2.5 py-2 tabular-nums text-slate-600">
                            {formatUnitPriceShort(prop.unitPricePerSqm)}
                          </td>
                        )}
                        {visibleColumns.area && (
                          <td className="whitespace-nowrap px-2.5 py-2 tabular-nums text-slate-700">
                            {prop.areaSqm !== null ? `${prop.areaSqm} m²` : "—"}
                          </td>
                        )}
                        {visibleColumns.ward && (
                          <td className="whitespace-nowrap px-2.5 py-2 text-slate-700">
                            {adminLevels.ward ?? "—"}
                          </td>
                        )}
                        {visibleColumns.province && (
                          <td className="whitespace-nowrap px-2.5 py-2 text-slate-600">
                            {adminLevels.province ?? "—"}
                          </td>
                        )}
                        {visibleColumns.contact && (
                          <td className="whitespace-nowrap px-2.5 py-2">
                            {ownerContact.name || ownerContact.phone ? (
                              <div className="space-y-0.5">
                                {ownerContact.name && (
                                  <div className="max-w-[135px] truncate text-xs font-semibold text-slate-800">
                                    {ownerContact.name}
                                  </div>
                                )}
                                {ownerContact.phone && (
                                  <div className="flex items-center gap-1.5">
                                    <a
                                      href={`tel:${ownerContact.phone}`}
                                      className="font-mono text-[11px] font-medium text-slate-700 hover:text-blue-600 hover:underline"
                                    >
                                      {ownerContact.phone}
                                    </a>
                                    <a
                                      href={`https://zalo.me/${ownerContact.phone}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 hover:bg-sky-100"
                                      title={`Nhắn Zalo ${ownerContact.phone}`}
                                    >
                                      Zalo
                                    </a>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        )}
                        {visibleColumns.transactionType && (
                          <td className="whitespace-nowrap px-2.5 py-2 text-slate-600">
                            {TRANSACTION_TYPE_LABELS[prop.transactionType]}
                          </td>
                        )}
                        {visibleColumns.propertyType && (
                          <td className="whitespace-nowrap px-2.5 py-2 text-slate-600">
                            {typeLabelMap.get(prop.propertyTypeCode) ??
                              prop.propertyTypeCode}
                          </td>
                        )}
                        {visibleColumns.availability && (
                          <td className="whitespace-nowrap px-2.5 py-2">
                            <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                              {AVAILABILITY_STATUS_LABELS[prop.availabilityStatus]}
                            </span>
                          </td>
                        )}
                        {visibleColumns.source && (
                          <td className="whitespace-nowrap px-2.5 py-2">
                            <div className="flex items-center gap-1.5">
                              {sourceName && (
                                <span className="inline-flex rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium text-indigo-700">
                                  {sourceName}
                                </span>
                              )}
                              <span
                                className={
                                  prop.verificationStatus === "VERIFIED"
                                    ? "inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700"
                                    : "inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800"
                                }
                              >
                                {prop.verificationStatus === "VERIFIED" && (
                                  <ShieldCheck className="h-3 w-3" />
                                )}
                                {VERIFICATION_STATUS_LABELS[prop.verificationStatus]}
                              </span>
                            </div>
                          </td>
                        )}
                        {showFitScoreCol && (
                          <td className="whitespace-nowrap px-2.5 py-2">
                            {!selectedCustomerId ? (
                              <span className="text-[11px] text-slate-400">
                                Chưa chọn khách hàng
                              </span>
                            ) : fitQuery.isLoading ? (
                              <span className="text-[11px] text-slate-400">
                                Đang tính...
                              </span>
                            ) : (() => {
                              const fit = fitMap.get(prop.id);
                              if (!fit) {
                                return (
                                  <span className="text-[11px] text-slate-400">
                                    Chưa đủ dữ liệu
                                  </span>
                                );
                              }
                              const badgeClass = fit.hasHardConflict
                                ? "border-red-200 bg-red-50 text-red-700"
                                : fit.score === null
                                  ? "border-slate-200 bg-slate-50 text-slate-600"
                                  : fit.score >= 80
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                    : fit.score >= 60
                                      ? "border-blue-200 bg-blue-50 text-blue-700"
                                      : "border-amber-200 bg-amber-50 text-amber-800";
                              return (
                                <button
                                  type="button"
                                  onClick={() => setActiveFitResult(fit)}
                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold hover:opacity-80 ${badgeClass}`}
                                  title="Xem chi tiết giải thích độ phù hợp"
                                >
                                  {fit.score !== null ? `${fit.score}%` : "—"} •{" "}
                                  {fit.classificationLabel}
                                </button>
                              );
                            })()}
                          </td>
                        )}
                        {visibleColumns.marketingContent && (
                          <td className="whitespace-nowrap px-2.5 py-2">
                            {(() => {
                              const info = draftsSummaryQuery.data?.[prop.id];
                              return (
                                <button
                                  type="button"
                                  onClick={() => setMarketingProp(prop)}
                                  className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                                >
                                  Soạn nội dung
                                  {info && info.count > 0 && (
                                    <span className="rounded-full bg-amber-200 px-1.5 text-[10px] text-amber-900">
                                      {info.count}
                                    </span>
                                  )}
                                </button>
                              );
                            })()}
                          </td>
                        )}
                        {visibleColumns.images && (
                          <td className="whitespace-nowrap px-2.5 py-2">
                            {(() => {
                              const imgInfo = thumbnailsMap[prop.id];
                              const displayable = imgInfo?.displayableCount ?? 0;
                              const pending = imgInfo?.pendingPermissionCount ?? 0;
                              if (displayable > 0) {
                                return (
                                  <button
                                    type="button"
                                    onClick={() => setGalleryProp(prop)}
                                    className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                                    title={`Mở thư viện ${displayable} ảnh được phép hiển thị`}
                                  >
                                    Xem ảnh ({displayable})
                                  </button>
                                );
                              }
                              if (pending > 0) {
                                return (
                                  <button
                                    type="button"
                                    onClick={() => setGalleryProp(prop)}
                                    className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 hover:bg-amber-100"
                                    title="Ảnh tham chiếu đang chờ xác minh quyền hiển thị"
                                  >
                                    Có ảnh chờ duyệt ({pending})
                                  </button>
                                );
                              }
                              return (
                                <button
                                  type="button"
                                  onClick={() => setGalleryProp(prop)}
                                  className="text-[11px] text-slate-400 hover:text-slate-600 hover:underline"
                                  title="Chưa có ảnh — bấm để mở thư viện"
                                >
                                  Chưa có ảnh
                                </button>
                              );
                            })()}
                          </td>
                        )}
                        <td className="whitespace-nowrap bg-white px-2.5 py-2 text-right lg:sticky lg:right-0 lg:shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.06)]">
                          <div className="inline-flex items-center gap-1">
                            <ShortlistFolderPopover
                              propertyId={prop.id}
                              propertyCode={prop.code}
                              isShortlisted={shortlistedIds.has(prop.id)}
                              onChanged={() => {
                                void queryClient.invalidateQueries({
                                  queryKey: ["shortlist"],
                                });
                                void queryClient.invalidateQueries({
                                  queryKey: ["dashboard"],
                                });
                              }}
                            />
                            <button
                              type="button"
                              onClick={() =>
                                navigate(`/properties/${prop.id}`, {
                                  state: {
                                    returnTo: `${location.pathname}${location.search}`,
                                  },
                                })
                              }
                              title="Xem chi tiết"
                              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingProperty(prop);
                                setDrawerOpen(true);
                              }}
                              title="Chỉnh sửa"
                              className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(prop)}
                              title="Xóa"
                              className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3 text-xs text-slate-500">
                <span>
                  Hiển thị{" "}
                  <strong className="text-slate-800">
                    {(page - 1) * (filters.pageSize ?? 12) + 1}–
                    {Math.min(page * (filters.pageSize ?? 12), total)}
                  </strong>{" "}
                  / {total.toLocaleString("vi-VN")} BĐS
                </span>
                <nav
                  aria-label="Phân trang danh sách BĐS"
                  className="inline-flex items-center gap-1"
                >
                  <button
                    type="button"
                    aria-label="Trang trước"
                    disabled={page <= 1}
                    onClick={() =>
                      updateFilterParam(
                        { page: String(Math.max(1, page - 1)) },
                        false,
                      )
                    }
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  {buildPaginationRange(page, totalPages, 4).map((item, idx) =>
                    item === "..." ? (
                      <span
                        key={`ellipsis-${idx}`}
                        className="inline-flex h-8 w-8 items-center justify-center text-slate-400"
                      >
                        ...
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        aria-current={item === page ? "page" : undefined}
                        onClick={() =>
                          updateFilterParam({ page: String(item) }, false)
                        }
                        className={`inline-flex h-8 min-w-[32px] items-center justify-center rounded-lg px-2 text-xs font-semibold transition-colors ${
                          item === page
                            ? "bg-blue-600 text-white shadow-sm"
                            : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {item}
                      </button>
                    ),
                  )}
                  <button
                    type="button"
                    aria-label="Trang sau"
                    disabled={page >= totalPages}
                    onClick={() =>
                      updateFilterParam(
                        { page: String(Math.min(totalPages, page + 1)) },
                        false,
                      )
                    }
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </nav>
              </div>
            )}
          </div>
        )}

        <PropertyFormDrawer
          open={drawerOpen}
          propertyTypes={propertyTypes}
          editingProperty={editingProperty}
          onClose={() => setDrawerOpen(false)}
          onSaved={() => {
            setDrawerOpen(false);
            void queryClient.invalidateQueries({ queryKey: ["properties"] });
          }}
          onSessionExpired={onSessionExpired}
        />

        {showExportModal && (
          <ModalPortal>
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Xác nhận xuất Excel"
              className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs overscroll-contain"
              onClick={() => setShowExportModal(false)}
            >
            <div
              className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-base font-bold text-slate-900">
                  Xuất danh sách BĐS ra Excel (.xlsx)
                </h2>
                <button
                  type="button"
                  onClick={() => setShowExportModal(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-xs text-slate-600">
                Mặc định file Excel xuất ra <strong>không bao gồm</strong> thông
                tin cá nhân nhạy cảm (tên, số điện thoại đầu chủ) theo chính
                sách bảo vệ dữ liệu OD-DATA-06.
              </p>
              <label className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={exportIncludePii}
                  onChange={(e) => setExportIncludePii(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                <span>
                  Bao gồm thông tin liên hệ đầu chủ (Họ tên, SĐT — dữ liệu PII)
                </span>
              </label>
              {exportIncludePii && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                  <strong>Cảnh báo bảo mật:</strong> File Excel sẽ chứa họ tên
                  và số điện thoại đầu chủ. Vui lòng lưu trữ an toàn và không
                  chia sẻ công khai.
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowExportModal(false)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={exportingExcel}
                  onClick={async () => {
                    setShowExportModal(false);
                    await handleExportExcel(exportIncludePii);
                  }}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {exportIncludePii
                    ? "Tôi xác nhận & Xuất kèm PII"
                    : "Xuất Excel (không PII)"}
                </button>
              </div>
            </div>
          </div>
          </ModalPortal>
        )}

        <MarketingPostModal
          property={marketingProp}
          onClose={() => setMarketingProp(null)}
          onDraftSaved={() => {
            void queryClient.invalidateQueries({
              queryKey: ["marketing-drafts-summary"],
            });
          }}
        />

        <FitScoreModal
          result={activeFitResult}
          customerName={selectedCustomerName}
          onClose={() => setActiveFitResult(null)}
        />

        {galleryProp && (
          <PropertyImageGalleryModal
            propertyId={galleryProp.id}
            propertyCode={galleryProp.code}
            propertyTitle={galleryProp.title}
            onClose={() => setGalleryProp(null)}
            onChanged={() => {
              const ids = items.map((p) => p.id);
              if (ids.length > 0) {
                getPrimaryThumbnailsBatch(ids)
                  .then((map) => setThumbnailsMap(map))
                  .catch(() => {});
              }
            }}
          />
        )}
      </div>
    </PageContainer>
  );
}
