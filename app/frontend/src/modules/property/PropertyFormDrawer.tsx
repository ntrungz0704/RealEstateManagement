import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { ModalPortal } from "../../components/ModalPortal";
import { listSources, type PropertySource } from "../source/source.api";
import {
  AVAILABILITY_STATUS_LABELS,
  TRANSACTION_TYPE_LABELS,
  VERIFICATION_STATUS_LABELS,
  createProperty,
  updateProperty,
  type AvailabilityStatus,
  type PropertyProfile,
  type PropertyTypeConfig,
  type TransactionType,
  type VerificationStatus,
} from "./property.api";

interface PropertyFormDrawerProps {
  open: boolean;
  propertyTypes: PropertyTypeConfig[];
  editingProperty: PropertyProfile | null;
  onClose: () => void;
  onSaved: (saved: PropertyProfile) => void;
  onSessionExpired: () => void;
}

export function PropertyFormDrawer({
  open,
  propertyTypes,
  editingProperty,
  onClose,
  onSaved,
  onSessionExpired,
}: PropertyFormDrawerProps) {
  const [title, setTitle] = useState("");
  const [transactionType, setTransactionType] =
    useState<TransactionType>("SALE");
  const [propertyTypeCode, setPropertyTypeCode] = useState("TOWNHOUSE");
  const [priceVnd, setPriceVnd] = useState("");
  const [areaSqm, setAreaSqm] = useState("");
  const [availabilityStatus, setAvailabilityStatus] =
    useState<AvailabilityStatus>("NEWLY_COLLECTED");
  const [verificationStatus, setVerificationStatus] =
    useState<VerificationStatus>("UNVERIFIED");
  const [sourceId, setSourceId] = useState("");
  const [fullAddress, setFullAddress] = useState("");
  const [district, setDistrict] = useState("");
  const [province, setProvince] = useState("");
  const [notes, setNotes] = useState("");
  const [customValues, setCustomValues] = useState<Record<string, string>>({});
  const [sources, setSources] = useState<PropertySource[]>([]);

  const [isDirty, setIsDirty] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    listSources()
      .then(setSources)
      .catch(() => {
        // Non-blocking if sources fail to load
      });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setIsDirty(false);
    if (editingProperty) {
      setTitle(editingProperty.title);
      setTransactionType(editingProperty.transactionType);
      setPropertyTypeCode(editingProperty.propertyTypeCode);
      setPriceVnd(
        editingProperty.priceVnd !== null
          ? String(editingProperty.priceVnd)
          : "",
      );
      setAreaSqm(
        editingProperty.areaSqm !== null ? String(editingProperty.areaSqm) : "",
      );
      setAvailabilityStatus(editingProperty.availabilityStatus);
      setVerificationStatus(editingProperty.verificationStatus);
      setSourceId(editingProperty.sourceId ?? "");
      setFullAddress(editingProperty.location?.fullAddress ?? "");
      setDistrict(editingProperty.location?.district ?? "");
      setProvince(editingProperty.location?.province ?? "");
      setNotes(editingProperty.notes ?? "");
      const map: Record<string, string> = {};
      for (const cf of editingProperty.customFields) {
        if (cf.fieldValue !== null) {
          map[cf.fieldKey] = cf.fieldValue;
        }
      }
      setCustomValues(map);
    } else {
      setTitle("");
      setTransactionType("SALE");
      setPropertyTypeCode(propertyTypes[0]?.code ?? "TOWNHOUSE");
      setPriceVnd("");
      setAreaSqm("");
      setAvailabilityStatus("NEWLY_COLLECTED");
      setVerificationStatus("UNVERIFIED");
      setSourceId("");
      setFullAddress("");
      setDistrict("");
      setProvince("");
      setNotes("");
      setCustomValues({});
    }
  }, [open, editingProperty, propertyTypes]);

  if (!open) {
    return null;
  }

  const selectedType = propertyTypes.find((t) => t.code === propertyTypeCode);

  const handleRequestClose = () => {
    if (
      isDirty &&
      !window.confirm("Bạn có thay đổi chưa lưu. Bạn chắc chắn muốn đóng?")
    ) {
      return;
    }
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (title.trim().length < 3) {
      setErrorMsg("Tiêu đề bất động sản phải có ít nhất 3 ký tự.");
      return;
    }

    const parsedPrice = priceVnd.trim() === "" ? null : Number(priceVnd.trim());
    if (
      parsedPrice !== null &&
      (!Number.isInteger(parsedPrice) || parsedPrice < 0)
    ) {
      setErrorMsg("Giá VND phải là số nguyên không âm.");
      return;
    }

    const parsedArea = areaSqm.trim() === "" ? null : Number(areaSqm.trim());
    if (
      parsedArea !== null &&
      (!Number.isFinite(parsedArea) || parsedArea <= 0)
    ) {
      setErrorMsg("Diện tích (m²) phải lớn hơn 0.");
      return;
    }

    const customFields = (selectedType?.customFields ?? [])
      .filter((def) => {
        const val = customValues[def.fieldKey];
        return val !== undefined && val.trim() !== "";
      })
      .map((def) => ({
        fieldKey: def.fieldKey,
        fieldValue: customValues[def.fieldKey] ?? null,
      }));

    const payload = {
      title: title.trim(),
      transactionType,
      propertyTypeCode,
      priceVnd: parsedPrice,
      areaSqm: parsedArea,
      availabilityStatus,
      verificationStatus,
      sourceId: sourceId.trim() === "" ? null : sourceId.trim(),
      notes,
      location:
        fullAddress.trim() || district.trim() || province.trim()
          ? {
              fullAddress: fullAddress.trim() || null,
              district: district.trim() || null,
              province: province.trim() || null,
            }
          : null,
      customFields,
    };

    setSubmitting(true);
    try {
      const saved = editingProperty
        ? await updateProperty(editingProperty.id, payload)
        : await createProperty(payload);
      onSaved(saved);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Lưu thất bại.";
      if (msg.includes("401") || msg.toLowerCase().includes("phiên")) {
        onSessionExpired();
        return;
      }
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[100] flex justify-end bg-slate-900/50 overscroll-contain"
        role="dialog"
        aria-modal="true"
        aria-label={
          editingProperty ? "Chỉnh sửa bất động sản" : "Thêm bất động sản mới"
        }
      >
      <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-lg font-semibold text-slate-900">
            {editingProperty
              ? `Chỉnh sửa ${editingProperty.code}`
              : "Thêm bất động sản mới"}
          </h2>
          <button
            type="button"
            onClick={handleRequestClose}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 space-y-4 overflow-y-auto p-6"
        >
          {errorMsg && (
            <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Tiêu đề <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setIsDirty(true);
              }}
              placeholder="Ví dụ: Nhà phố 4 tầng mặt tiền Quận 7"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Loại giao dịch <span className="text-red-500">*</span>
              </label>
              <select
                value={transactionType}
                onChange={(e) => {
                  setTransactionType(e.target.value as TransactionType);
                  setIsDirty(true);
                }}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              >
                {(
                  Object.keys(TRANSACTION_TYPE_LABELS) as TransactionType[]
                ).map((k) => (
                  <option key={k} value={k}>
                    {TRANSACTION_TYPE_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Loại hình BĐS <span className="text-red-500">*</span>
              </label>
              <select
                value={propertyTypeCode}
                onChange={(e) => {
                  setPropertyTypeCode(e.target.value);
                  setCustomValues({});
                  setIsDirty(true);
                }}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              >
                {propertyTypes.map((t) => (
                  <option key={t.code} value={t.code}>
                    {t.displayName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Giá (VND)
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={priceVnd}
                onChange={(e) => {
                  setPriceVnd(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="Để trống nếu thỏa thuận"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Diện tích (m²)
              </label>
              <input
                type="number"
                min={0.01}
                step="0.01"
                value={areaSqm}
                onChange={(e) => {
                  setAreaSqm(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="Ví dụ: 85.5"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Trạng thái khả dụng
              </label>
              <select
                value={availabilityStatus}
                onChange={(e) => {
                  setAvailabilityStatus(e.target.value as AvailabilityStatus);
                  setIsDirty(true);
                }}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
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
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Trạng thái xác minh
              </label>
              <select
                value={verificationStatus}
                onChange={(e) => {
                  setVerificationStatus(e.target.value as VerificationStatus);
                  setIsDirty(true);
                }}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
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

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Nguồn hàng
            </label>
            <select
              value={sourceId}
              onChange={(e) => {
                setSourceId(e.target.value);
                setIsDirty(true);
              }}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            >
              <option value="">-- Không chọn nguồn --</option>
              {sources.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-3 rounded-md border border-slate-200 p-4">
            <h3 className="text-sm font-semibold text-slate-800">Địa chỉ</h3>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Địa chỉ đầy đủ
              </label>
              <input
                type="text"
                value={fullAddress}
                onChange={(e) => {
                  setFullAddress(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Quận / Huyện
                </label>
                <input
                  type="text"
                  value={district}
                  onChange={(e) => {
                    setDistrict(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Tỉnh / Thành phố
                </label>
                <input
                  type="text"
                  value={province}
                  onChange={(e) => {
                    setProvince(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {selectedType && selectedType.customFields.length > 0 && (
            <div className="space-y-3 rounded-md border border-slate-200 p-4">
              <h3 className="text-sm font-semibold text-slate-800">
                Thông số bổ sung ({selectedType.displayName})
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {selectedType.customFields.map((def) => {
                  const val = customValues[def.fieldKey] ?? "";
                  return (
                    <div key={def.fieldKey}>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        {def.fieldLabel}
                      </label>
                      {def.valueType === "SELECT" && def.options ? (
                        <select
                          value={val}
                          onChange={(e) => {
                            setCustomValues((prev) => ({
                              ...prev,
                              [def.fieldKey]: e.target.value,
                            }));
                            setIsDirty(true);
                          }}
                          className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                        >
                          <option value="">-- Chọn --</option>
                          {def.options.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : def.valueType === "BOOLEAN" ? (
                        <select
                          value={val}
                          onChange={(e) => {
                            setCustomValues((prev) => ({
                              ...prev,
                              [def.fieldKey]: e.target.value,
                            }));
                            setIsDirty(true);
                          }}
                          className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                        >
                          <option value="">-- Chọn --</option>
                          <option value="true">Có</option>
                          <option value="false">Không</option>
                        </select>
                      ) : (
                        <input
                          type={
                            def.valueType === "NUMBER"
                              ? "number"
                              : def.valueType === "DATE"
                                ? "date"
                                : "text"
                          }
                          step={def.valueType === "NUMBER" ? "any" : undefined}
                          value={val}
                          onChange={(e) => {
                            setCustomValues((prev) => ({
                              ...prev,
                              [def.fieldKey]: e.target.value,
                            }));
                            setIsDirty(true);
                          }}
                          className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Ghi chú
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setIsDirty(true);
              }}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={handleRequestClose}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting ? "Đang lưu..." : "Lưu bất động sản"}
            </button>
          </div>
        </form>
      </div>
    </div>
    </ModalPortal>
  );
}
