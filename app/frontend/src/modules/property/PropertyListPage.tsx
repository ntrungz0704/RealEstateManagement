import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, Eye, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import {
  AVAILABILITY_STATUS_LABELS,
  TRANSACTION_TYPE_LABELS,
  VERIFICATION_STATUS_LABELS,
  deleteProperty,
  formatVnd,
  listProperties,
  listPropertyTypes,
  type PropertyProfile,
  type PropertyTypeConfig,
} from "./property.api";
import { PropertyFormDrawer } from "./PropertyFormDrawer";

interface PropertyListPageProps {
  onSessionExpired: () => void;
}

export function PropertyListPage({ onSessionExpired }: PropertyListPageProps) {
  const navigate = useNavigate();
  const [items, setItems] = useState<PropertyProfile[]>([]);
  const [propertyTypes, setPropertyTypes] = useState<PropertyTypeConfig[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingProperty, setEditingProperty] =
    useState<PropertyProfile | null>(null);

  const fetchAll = useCallback(
    async (targetPage: number) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const [listRes, typesRes] = await Promise.all([
          listProperties(targetPage, 20),
          listPropertyTypes(),
        ]);
        setItems(listRes.items);
        setPage(listRes.pagination.page);
        setTotalPages(listRes.pagination.totalPages);
        setTotal(listRes.pagination.total);
        setPropertyTypes(typesRes);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Không thể tải danh sách BĐS.";
        if (msg.includes("401") || msg.toLowerCase().includes("phiên")) {
          onSessionExpired();
          return;
        }
        setErrorMsg(msg);
      } finally {
        setLoading(false);
      }
    },
    [onSessionExpired],
  );

  useEffect(() => {
    void fetchAll(page);
  }, [fetchAll, page]);

  const typeLabelMap = new Map(
    propertyTypes.map((t) => [t.code, t.displayName]),
  );

  const handleDelete = async (prop: PropertyProfile) => {
    if (
      !window.confirm(
        `Bạn có chắc chắn muốn xóa bất động sản "${prop.code} - ${prop.title}"?`,
      )
    ) {
      return;
    }
    try {
      await deleteProperty(prop.id);
      await fetchAll(page);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Xóa thất bại.";
      if (msg.includes("401") || msg.toLowerCase().includes("phiên")) {
        onSessionExpired();
        return;
      }
      setErrorMsg(msg);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Kho BĐS</h1>
          <p className="text-sm text-slate-500">
            Quản lý hồ sơ bất động sản, trạng thái khả dụng, xác minh và tài
            liệu ({total} hồ sơ)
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

      {loading && (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Đang tải danh sách bất động sản...
        </div>
      )}

      {!loading && errorMsg && (
        <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => void fetchAll(page)}
            className="inline-flex items-center gap-1 rounded-md border border-red-300 bg-white px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Thử lại
          </button>
        </div>
      )}

      {!loading && !errorMsg && items.length === 0 && (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white p-12 text-center">
          <Building2 className="mx-auto h-10 w-10 text-slate-400" />
          <h3 className="mt-3 text-sm font-semibold text-slate-900">
            Chưa có bất động sản nào
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Bắt đầu bằng cách thêm hồ sơ bất động sản đầu tiên.
          </p>
          <button
            type="button"
            onClick={() => {
              setEditingProperty(null);
              setDrawerOpen(true);
            }}
            className="mt-4 inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            Thêm bất động sản
          </button>
        </div>
      )}

      {!loading && !errorMsg && items.length > 0 && (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-medium uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Mã</th>
                  <th className="px-4 py-3">Tiêu đề</th>
                  <th className="px-4 py-3">Giao dịch</th>
                  <th className="px-4 py-3">Loại hình</th>
                  <th className="px-4 py-3">Giá</th>
                  <th className="px-4 py-3">Diện tích</th>
                  <th className="px-4 py-3">Khả dụng</th>
                  <th className="px-4 py-3">Xác minh</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((prop) => (
                  <tr key={prop.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-slate-700">
                      {prop.code}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      <button
                        type="button"
                        onClick={() => navigate(`/properties/${prop.id}`)}
                        className="text-left hover:underline"
                      >
                        {prop.title}
                      </button>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {TRANSACTION_TYPE_LABELS[prop.transactionType]}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {typeLabelMap.get(prop.propertyTypeCode) ??
                        prop.propertyTypeCode}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                      {formatVnd(prop.priceVnd)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {prop.areaSqm !== null ? `${prop.areaSqm} m²` : "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        {AVAILABILITY_STATUS_LABELS[prop.availabilityStatus]}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                        {VERIFICATION_STATUS_LABELS[prop.verificationStatus]}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => navigate(`/properties/${prop.id}`)}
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
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
                >
                  Trước
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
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
          void fetchAll(page);
        }}
        onSessionExpired={onSessionExpired}
      />
    </div>
  );
}
