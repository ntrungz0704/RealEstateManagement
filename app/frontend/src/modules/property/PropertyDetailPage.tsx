import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, FileText, Pencil, Trash2, Upload } from "lucide-react";
import {
  AVAILABILITY_STATUS_LABELS,
  TRANSACTION_TYPE_LABELS,
  VERIFICATION_STATUS_LABELS,
  deleteProperty,
  deletePropertyMedia,
  formatVnd,
  getPropertyById,
  listPropertyMedia,
  listPropertyTypes,
  updateProperty,
  uploadPropertyMedia,
  type AvailabilityStatus,
  type PropertyMediaItem,
  type PropertyProfile,
  type PropertyTypeConfig,
  type VerificationStatus,
} from "./property.api";
import { PropertyFormDrawer } from "./PropertyFormDrawer";

interface PropertyDetailPageProps {
  onSessionExpired: () => void;
}

export function PropertyDetailPage({
  onSessionExpired,
}: PropertyDetailPageProps) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [property, setProperty] = useState<PropertyProfile | null>(null);
  const [propertyTypes, setPropertyTypes] = useState<PropertyTypeConfig[]>([]);
  const [media, setMedia] = useState<PropertyMediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const loadData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [propRes, typesRes, mediaRes] = await Promise.all([
        getPropertyById(id),
        listPropertyTypes(),
        listPropertyMedia(id),
      ]);
      setProperty(propRes);
      setPropertyTypes(typesRes);
      setMedia(mediaRes);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Không thể tải hồ sơ BĐS.";
      if (msg.includes("401") || msg.toLowerCase().includes("phiên")) {
        onSessionExpired();
        return;
      }
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }, [id, onSessionExpired]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleStatusChange = async (
    field: "availabilityStatus" | "verificationStatus",
    value: string,
  ) => {
    if (!property) return;
    try {
      const updated = await updateProperty(property.id, {
        [field]: value,
      });
      setProperty(updated);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Cập nhật trạng thái thất bại.";
      setErrorMsg(msg);
    }
  };

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!property || !e.target.files || e.target.files.length === 0) return;
    setMediaError(null);
    setUploading(true);
    try {
      for (const file of Array.from(e.target.files)) {
        await uploadPropertyMedia(property.id, file, "GENERAL", false);
      }
      const updatedMedia = await listPropertyMedia(property.id);
      setMedia(updatedMedia);
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : "Tải tệp thất bại.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleDeleteMedia = async (mediaId: string) => {
    if (!property) return;
    if (!window.confirm("Bạn có chắc chắn muốn xóa tệp này?")) return;
    setMediaError(null);
    try {
      await deletePropertyMedia(property.id, mediaId);
      setMedia((prev) => prev.filter((m) => m.id !== mediaId));
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : "Xóa tệp thất bại.");
    }
  };

  const handleDeleteProperty = async () => {
    if (!property) return;
    if (
      !window.confirm(
        `Bạn có chắc chắn muốn xóa bất động sản "${property.code}"?`,
      )
    ) {
      return;
    }
    await deleteProperty(property.id);
    navigate("/properties");
  };

  if (loading) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Đang tải chi tiết bất động sản...
      </div>
    );
  }

  if (errorMsg || !property) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => navigate("/properties")}
          className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay lại danh sách
        </button>
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {errorMsg ?? "Không tìm thấy bất động sản."}
        </div>
      </div>
    );
  }

  const typeDisplay =
    propertyTypes.find((t) => t.code === property.propertyTypeCode)
      ?.displayName ?? property.propertyTypeCode;

  const images = media.filter((m) => m.mediaType === "IMAGE");
  const documents = media.filter((m) => m.mediaType === "DOCUMENT");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate("/properties")}
            className="rounded-md border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                {property.code}
              </span>
              <span className="text-xs font-medium text-slate-500">
                {TRANSACTION_TYPE_LABELS[property.transactionType]} •{" "}
                {typeDisplay}
              </span>
            </div>
            <h1 className="mt-1 text-xl font-semibold text-slate-900">
              {property.title}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Pencil className="h-4 w-4" />
            Chỉnh sửa
          </button>
          <button
            type="button"
            onClick={() => void handleDeleteProperty()}
            className="inline-flex items-center gap-2 rounded-md border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" />
            Xóa
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-lg border border-slate-200 bg-white p-6">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              Thông tin cơ bản
            </h2>
            <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <dt className="text-xs text-slate-500">Giá</dt>
                <dd className="mt-1 text-base font-semibold text-slate-900">
                  {formatVnd(property.priceVnd)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Diện tích</dt>
                <dd className="mt-1 text-base font-semibold text-slate-900">
                  {property.areaSqm !== null ? `${property.areaSqm} m²` : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Đơn giá / m²</dt>
                <dd className="mt-1 text-base font-semibold text-slate-900">
                  {property.unitPricePerSqm !== null
                    ? `${formatVnd(property.unitPricePerSqm)}/m²`
                    : "—"}
                </dd>
              </div>
            </dl>
            {property.location?.fullAddress && (
              <div className="mt-4 border-t border-slate-100 pt-4 text-sm text-slate-700">
                <span className="font-medium text-slate-500">Địa chỉ: </span>
                {property.location.fullAddress}
              </div>
            )}
            {property.notes && (
              <div className="mt-4 border-t border-slate-100 pt-4 text-sm text-slate-700">
                <span className="font-medium text-slate-500">Ghi chú: </span>
                {property.notes}
              </div>
            )}
          </div>

          {property.customFields.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-white p-6">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
                Thông số bổ sung
              </h2>
              <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
                {property.customFields.map((cf) => (
                  <div key={cf.fieldKey}>
                    <dt className="text-xs text-slate-500">{cf.fieldLabel}</dt>
                    <dd className="mt-1 text-sm font-medium text-slate-900">
                      {cf.valueType === "BOOLEAN"
                        ? cf.fieldValue === "true"
                          ? "Có"
                          : "Không"
                        : (cf.fieldValue ?? "—")}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          <div className="rounded-lg border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
                Hình ảnh & Tài liệu PDF ({media.length})
              </h2>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800">
                <Upload className="h-3.5 w-3.5" />
                {uploading ? "Đang tải lên..." : "Tải ảnh / PDF"}
                <input
                  type="file"
                  multiple
                  accept=".jpg,.jpeg,.png,.webp,.pdf"
                  disabled={uploading}
                  onChange={handleUploadFiles}
                  className="hidden"
                />
              </label>
            </div>

            {mediaError && (
              <div className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {mediaError}
              </div>
            )}

            {images.length > 0 && (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {images.map((img) => (
                  <div
                    key={img.id}
                    className="group relative overflow-hidden rounded-md border border-slate-200"
                  >
                    <img
                      src={img.url}
                      alt={img.fileName}
                      className="h-32 w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => void handleDeleteMedia(img.id)}
                      className="absolute right-1.5 top-1.5 rounded bg-white/90 p-1 text-red-600 shadow hover:bg-white"
                      title="Xóa ảnh"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {documents.length > 0 && (
              <ul className="mt-4 divide-y divide-slate-100 rounded-md border border-slate-200">
                {documents.map((doc) => (
                  <li
                    key={doc.id}
                    className="flex items-center justify-between px-3 py-2 text-sm"
                  >
                    <a
                      href={doc.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 text-slate-700 hover:underline"
                    >
                      <FileText className="h-4 w-4 text-red-500" />
                      {doc.fileName}
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleDeleteMedia(doc.id)}
                      className="rounded p-1 text-slate-400 hover:text-red-600"
                      title="Xóa tài liệu"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {media.length === 0 && (
              <p className="mt-4 text-sm text-slate-500">
                Chưa có hình ảnh hoặc tài liệu PDF nào.
              </p>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              Trạng thái độc lập
            </h2>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Trạng thái khả dụng
              </label>
              <select
                value={property.availabilityStatus}
                onChange={(e) =>
                  void handleStatusChange(
                    "availabilityStatus",
                    e.target.value as AvailabilityStatus,
                  )
                }
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              >
                {(
                  Object.keys(
                    AVAILABILITY_STATUS_LABELS,
                  ) as AvailabilityStatus[]
                ).map((k) => (
                  <option key={k} value={k}>
                    {AVAILABILITY_STATUS_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Trạng thái xác minh
              </label>
              <select
                value={property.verificationStatus}
                onChange={(e) =>
                  void handleStatusChange(
                    "verificationStatus",
                    e.target.value as VerificationStatus,
                  )
                }
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              >
                {(
                  Object.keys(
                    VERIFICATION_STATUS_LABELS,
                  ) as VerificationStatus[]
                ).map((k) => (
                  <option key={k} value={k}>
                    {VERIFICATION_STATUS_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      <PropertyFormDrawer
        open={drawerOpen}
        propertyTypes={propertyTypes}
        editingProperty={property}
        onClose={() => setDrawerOpen(false)}
        onSaved={(saved) => {
          setProperty(saved);
          setDrawerOpen(false);
        }}
        onSessionExpired={onSessionExpired}
      />
    </div>
  );
}
