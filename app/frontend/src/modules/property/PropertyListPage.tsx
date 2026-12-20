import { useEffect, useMemo, useState } from "react";
import { PageContainer } from "../../components/layout/PageContainer";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  Eye,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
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
import { NaturalLanguageSearchBar } from "./NaturalLanguageSearchBar";
import { PropertyFormDrawer } from "./PropertyFormDrawer";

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
      pageSize: 20,
    };
  }, [searchParams]);

  const [keywordInput, setKeywordInput] = useState(filters.keyword ?? "");
  useEffect(() => {
    setKeywordInput(filters.keyword ?? "");
  }, [filters.keyword]);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingProperty, setEditingProperty] =
    useState<PropertyProfile | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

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
    setKeywordInput("");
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
      label: `Quận/Huyện: ${filters.district}`,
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

  const items = listQuery.data?.items ?? [];
  const pagination = listQuery.data?.pagination;
  const total = pagination?.total ?? 0;
  const totalPages = pagination?.totalPages ?? 1;
  const page = pagination?.page ?? filters.page ?? 1;

  return (
    <PageContainer>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">Kho BĐS</h1>
            <p className="text-sm text-slate-500">
              Tìm kiếm, lọc đa tiêu chí và quản lý hồ sơ bất động sản ({total}{" "}
              kết quả)
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingProperty(null);
              setDrawerOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            Thêm bất động sản
          </button>
        </div>

        <NaturalLanguageSearchBar
          onSessionExpired={onSessionExpired}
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

        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateFilterParam({ keyword: keywordInput });
            }}
            className="flex flex-wrap gap-2"
          >
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                aria-label="Tìm kiếm bất động sản"
                value={keywordInput}
                onChange={(e) => setKeywordInput(e.target.value)}
                placeholder="Tìm theo tiêu đề, mã BDS-*, địa chỉ..."
                className="w-full rounded-md border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              Tìm kiếm
            </button>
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
          </form>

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
              aria-label="Lọc quận/huyện"
              value={filters.district ?? ""}
              onChange={(e) => updateFilterParam({ district: e.target.value })}
              placeholder="Quận / Huyện..."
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
                    <th className="whitespace-nowrap px-2.5 py-2">Mã</th>
                    <th className="px-2.5 py-2">Tiêu đề</th>
                    <th className="whitespace-nowrap px-2.5 py-2">Giao dịch</th>
                    <th className="whitespace-nowrap px-2.5 py-2">Loại hình</th>
                    <th className="whitespace-nowrap px-2.5 py-2">Giá</th>
                    <th className="whitespace-nowrap px-2.5 py-2">Diện tích</th>
                    <th className="whitespace-nowrap px-2.5 py-2">Khả dụng</th>
                    <th className="whitespace-nowrap px-2.5 py-2">Xác minh</th>
                    <th className="sticky right-0 whitespace-nowrap bg-slate-50 px-2.5 py-2 text-right shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.06)]">
                      Thao tác
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((prop) => (
                    <tr key={prop.id} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap px-2.5 py-2 font-mono text-xs font-semibold text-slate-700">
                        {prop.code}
                      </td>
                      <td className="max-w-[220px] truncate px-2.5 py-2 font-medium text-slate-900">
                        <button
                          type="button"
                          onClick={() =>
                            navigate(`/properties/${prop.id}`, {
                              state: {
                                returnTo: `${location.pathname}${location.search}`,
                              },
                            })
                          }
                          className="truncate text-left hover:underline"
                          title={prop.title}
                        >
                          {prop.title}
                        </button>
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 text-slate-600">
                        {TRANSACTION_TYPE_LABELS[prop.transactionType]}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 text-slate-600">
                        {typeLabelMap.get(prop.propertyTypeCode) ??
                          prop.propertyTypeCode}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 font-semibold tabular-nums text-slate-900">
                        {formatVnd(prop.priceVnd)}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 tabular-nums text-slate-600">
                        {prop.areaSqm !== null ? `${prop.areaSqm} m²` : "—"}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2">
                        <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          {AVAILABILITY_STATUS_LABELS[prop.availabilityStatus]}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2">
                        <span
                          className={
                            prop.verificationStatus === "VERIFIED"
                              ? "inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700"
                              : "inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800"
                          }
                        >
                          {VERIFICATION_STATUS_LABELS[prop.verificationStatus]}
                        </span>
                      </td>
                      <td className="sticky right-0 whitespace-nowrap bg-white px-2.5 py-2 text-right shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.06)]">
                        <div className="inline-flex items-center gap-1">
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
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-600">
                <span>
                  Trang {page} / {totalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() =>
                      updateFilterParam(
                        { page: String(Math.max(1, page - 1)) },
                        false,
                      )
                    }
                    className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
                  >
                    Trước
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() =>
                      updateFilterParam(
                        { page: String(Math.min(totalPages, page + 1)) },
                        false,
                      )
                    }
                    className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
                  >
                    Sau
                  </button>
                </div>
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
      </div>
    </PageContainer>
  );
}
