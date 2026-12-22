import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Globe,
  Link2,
  Loader2,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import {
  confirmCreateFromUrl,
  confirmLinkFromUrl,
  exportScanToExcel,
  scanCollectionUrl,
  type ScanUrlResponse,
} from "./collection.api";

const PROPERTY_TYPE_OPTIONS = [
  { code: "TOWNHOUSE", label: "Nhà phố" },
  { code: "APARTMENT", label: "Căn hộ / Chung cư" },
  { code: "VILLA", label: "Biệt thự" },
  { code: "SHOPHOUSE", label: "Nhà mặt phố / Shophouse" },
  { code: "LAND", label: "Đất nền / Đất thổ cư" },
];

function generateIdempotencyKey(): string {
  return `wp08-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function UrlCollectionPanel() {
  const [urlInput, setUrlInput] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ScanUrlResponse | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string>("");

  // Editable human-review form state
  const [title, setTitle] = useState("");
  const [transactionType, setTransactionType] = useState<"SALE" | "RENT">(
    "SALE",
  );
  const [propertyTypeCode, setPropertyTypeCode] = useState("TOWNHOUSE");
  const [priceVndInput, setPriceVndInput] = useState("");
  const [areaSqmInput, setAreaSqmInput] = useState("");
  const [fullAddress, setFullAddress] = useState("");
  const [province, setProvince] = useState("");
  const [district, setDistrict] = useState("");
  const [ward, setWard] = useState("");
  const [notes, setNotes] = useState("");
  const [selectedImageUrls, setSelectedImageUrls] = useState<string[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successResult, setSuccessResult] = useState<{
    mode: "create" | "link";
    propertyId: string;
    propertyCode?: string;
  } | null>(null);

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setScanError("Vui lòng nhập URL bất động sản công khai (http/https).");
      return;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        setScanError("Chỉ hỗ trợ URL bắt đầu bằng http:// hoặc https://.");
        return;
      }
    } catch {
      setScanError("Định dạng URL không hợp lệ.");
      return;
    }

    setScanning(true);
    setScanError(null);
    setSubmitError(null);
    setSuccessResult(null);

    try {
      const res = await scanCollectionUrl(trimmed);
      setScanResult(res);
      setIdempotencyKey(generateIdempotencyKey());
      setTitle(res.normalized.title ?? "");
      setTransactionType(res.normalized.transactionType ?? "SALE");
      setPropertyTypeCode(res.normalized.propertyTypeCode ?? "TOWNHOUSE");
      setPriceVndInput(
        res.normalized.priceVnd !== null ? String(res.normalized.priceVnd) : "",
      );
      setAreaSqmInput(
        res.normalized.areaSqm !== null ? String(res.normalized.areaSqm) : "",
      );
      setFullAddress(res.normalized.fullAddress ?? "");
      setProvince(res.normalized.province ?? "");
      setDistrict(res.normalized.district ?? "");
      setWard(res.normalized.ward ?? "");
      setNotes(res.normalized.notes ?? "");
      setSelectedImageUrls([]);
    } catch (err) {
      setScanError(
        err instanceof Error
          ? err.message
          : "Không thể thu thập dữ liệu từ URL này.",
      );
    } finally {
      setScanning(false);
    }
  };

  const handleConfirmCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanResult || submitting) return;
    if (!title.trim()) {
      setSubmitError("Vui lòng nhập tiêu đề bất động sản trước khi lưu.");
      return;
    }

    const parsedPrice =
      priceVndInput.trim() === "" ? null : Math.round(Number(priceVndInput));
    const parsedArea =
      areaSqmInput.trim() === "" ? null : Number(areaSqmInput);

    if (parsedPrice !== null && (!Number.isFinite(parsedPrice) || parsedPrice < 0)) {
      setSubmitError("Giá VND không hợp lệ.");
      return;
    }
    if (parsedArea !== null && (!Number.isFinite(parsedArea) || parsedArea <= 0)) {
      setSubmitError("Diện tích (m²) phải lớn hơn 0.");
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await confirmCreateFromUrl({
        sourceUrl: scanResult.finalUrl,
        title: title.trim(),
        transactionType,
        propertyTypeCode,
        priceVnd: parsedPrice,
        areaSqm: parsedArea,
        province: province.trim() || null,
        district: district.trim() || null,
        ward: ward.trim() || null,
        fullAddress: fullAddress.trim() || null,
        notes: notes.trim() || null,
        rawExtracted: scanResult.extracted as unknown as Record<string, unknown>,
        approvedImageUrls: selectedImageUrls,
        idempotencyKey,
      });
      setSuccessResult({
        mode: "create",
        propertyId: res.propertyId,
        propertyCode: res.propertyCode,
      });
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Không thể tạo bất động sản mới.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmLink = async () => {
    if (!scanResult?.duplicate.candidate || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await confirmLinkFromUrl({
        sourceUrl: scanResult.finalUrl,
        propertyId: scanResult.duplicate.candidate.propertyId,
        rawExtracted: scanResult.extracted as unknown as Record<string, unknown>,
        normalizedPayload: scanResult.normalized as unknown as Record<
          string,
          unknown
        >,
        approvedImageUrls: selectedImageUrls,
        idempotencyKey,
      });
      setSuccessResult({
        mode: "link",
        propertyId: res.propertyId,
        propertyCode: scanResult.duplicate.candidate.code,
      });
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Không thể liên kết nguồn với bất động sản hiện có.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setUrlInput("");
    setScanResult(null);
    setScanError(null);
    setSubmitError(null);
    setSuccessResult(null);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Globe className="h-4 w-4" />
            </div>
            <h2 className="text-base font-semibold text-slate-900">
              Thu thập từ 1 URL công khai (WP-08 MVP)
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Trích xuất thông tin qua Generic HTML Adapter, kiểm tra trùng lặp
            TQ-01 và yêu cầu bạn rà soát, xác nhận trước khi lưu. Không tự động
            tải ảnh và không ghi đè dữ liệu hiện có.
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          SSRF Protected · Human Review
        </span>
      </div>

      <form onSubmit={(e) => void handleScan(e)} className="flex flex-col gap-2 sm:flex-row">
        <input
          type="url"
          aria-label="URL bất động sản công khai"
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder="https://example.com/ban-nha-pho-quan-tan-binh..."
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
          disabled={scanning || submitting}
        />
        <button
          type="submit"
          disabled={scanning || submitting}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
        >
          {scanning ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Đang thu thập...
            </>
          ) : (
            <>
              <Globe className="h-4 w-4" />
              Thu thập & Xem trước
            </>
          )}
        </button>
      </form>

      {scanError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          <span>{scanError}</span>
          <button
            type="button"
            onClick={() => setScanError(null)}
            className="shrink-0 text-xs font-medium underline"
          >
            Đóng
          </button>
        </div>
      )}

      {successResult && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4" />
            {successResult.mode === "create"
              ? `Đã tạo thành công BĐS mới ${successResult.propertyCode ?? ""} kèm nguồn gốc!`
              : `Đã liên kết nguồn gốc với BĐS ${successResult.propertyCode ?? ""} (không ghi đè dữ liệu hiện có).`}
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to={`/properties/${successResult.propertyId}`}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
            >
              Xem hồ sơ BĐS
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Thu thập URL khác
            </button>
          </div>
        </div>
      )}

      {scanResult && !successResult && (
        <div className="space-y-4 border-t border-slate-200 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span>
              Adapter: <strong>{scanResult.adapterName}</strong> · URL:{" "}
              <a
                href={scanResult.finalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:underline"
              >
                {scanResult.finalUrl}
              </a>
            </span>
            {!scanResult.hasExtractedData && (
              <span className="rounded bg-amber-50 px-2 py-0.5 font-medium text-amber-800">
                Trích xuất được ít dữ liệu — vui lòng bổ sung thủ công
              </span>
            )}
          </div>

          {/* TQ-01 Duplicate Detection Banner */}
          <div
            className={`rounded-lg border p-3.5 text-xs ${
              scanResult.duplicate.classification === "HIGH"
                ? "border-amber-300 bg-amber-50 text-amber-900"
                : scanResult.duplicate.classification === "MEDIUM"
                  ? "border-blue-200 bg-blue-50 text-blue-900"
                  : "border-emerald-200 bg-emerald-50 text-emerald-900"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Kiểm tra trùng lặp (TQ-01): {scanResult.duplicate.classification}
                {scanResult.duplicate.score !== null &&
                  ` (Điểm: ${scanResult.duplicate.score})`}
              </div>
              {scanResult.duplicate.candidate && (
                <Link
                  to={`/properties/${scanResult.duplicate.candidate.propertyId}`}
                  target="_blank"
                  className="inline-flex items-center gap-1 font-medium underline"
                >
                  Xem BĐS trùng ({scanResult.duplicate.candidate.code})
                  <ExternalLink className="h-3 w-3" />
                </Link>
              )}
            </div>
            <p className="mt-1">{scanResult.duplicate.reason}</p>
            {scanResult.duplicate.candidate && (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-current/20 bg-white/80 p-2.5 text-slate-800">
                <div>
                  <span className="font-mono font-semibold">
                    {scanResult.duplicate.candidate.code}
                  </span>{" "}
                  — {scanResult.duplicate.candidate.title}
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleConfirmLink()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  Xác nhận liên kết nguồn (không ghi đè)
                </button>
              </div>
            )}
          </div>

          {submitError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700"
            >
              {submitError}
            </div>
          )}

          {/* Human Review Editable Form */}
          <form
            onSubmit={(e) => void handleConfirmCreate(e)}
            className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4"
          >
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Rà soát & Chỉnh sửa trước khi tạo BĐS mới
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Tiêu đề BĐS *{" "}
                  <span className="font-normal text-slate-400">
                    ({scanResult.extracted.title.method})
                  </span>
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Loại giao dịch
                </label>
                <select
                  value={transactionType}
                  onChange={(e) =>
                    setTransactionType(e.target.value as "SALE" | "RENT")
                  }
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                >
                  <option value="SALE">Bán</option>
                  <option value="RENT">Cho thuê</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Loại hình BĐS
                </label>
                <select
                  value={propertyTypeCode}
                  onChange={(e) => setPropertyTypeCode(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                >
                  {PROPERTY_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Giá (VND){" "}
                  <span className="font-normal text-slate-400">
                    ({scanResult.extracted.priceRaw.value ?? "chưa trích xuất"})
                  </span>
                </label>
                <input
                  type="number"
                  min={0}
                  value={priceVndInput}
                  onChange={(e) => setPriceVndInput(e.target.value)}
                  placeholder="VD: 5500000000"
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Diện tích (m²){" "}
                  <span className="font-normal text-slate-400">
                    ({scanResult.extracted.areaRaw.value ?? "chưa trích xuất"})
                  </span>
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.1"
                  value={areaSqmInput}
                  onChange={(e) => setAreaSqmInput(e.target.value)}
                  placeholder="VD: 65"
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>

              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Địa chỉ đầy đủ
                </label>
                <input
                  type="text"
                  value={fullAddress}
                  onChange={(e) => setFullAddress(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Phường / Xã
                </label>
                <input
                  type="text"
                  value={ward}
                  onChange={(e) => setWard(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Quận / Huyện
                </label>
                <input
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>

              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Ghi chú / Mô tả trích xuất
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>

              {scanResult.normalized.imageUrls.length > 0 && (
                <div className="md:col-span-2 rounded-md border border-amber-200 bg-amber-50/60 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">
                      Hình ảnh phát hiện từ nguồn ({scanResult.normalized.imageUrls.length})
                    </span>
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                      Trạng thái mặc định: PERMISSION_REQUIRED
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600">
                    Chọn các URL ảnh bạn muốn lưu tham chiếu nguồn vào hồ sơ BĐS. Việc chọn chỉ lưu tham chiếu, không tự động cấp quyền hiển thị, cache, lưu trữ hay sử dụng thương mại.
                  </p>
                  <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto">
                    {scanResult.normalized.imageUrls.map((imgUrl, idx) => {
                      const checked = selectedImageUrls.includes(imgUrl);
                      let hostLabel = imgUrl;
                      try {
                        hostLabel = new URL(imgUrl).hostname;
                      } catch {
                        // keep raw
                      }
                      return (
                        <label
                          key={`${imgUrl}-${idx}`}
                          className="flex cursor-pointer items-center gap-2 rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs hover:bg-slate-50"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedImageUrls((prev) => [...prev, imgUrl]);
                              } else {
                                setSelectedImageUrls((prev) =>
                                  prev.filter((u) => u !== imgUrl),
                                );
                              }
                            }}
                            className="h-3.5 w-3.5 rounded border-slate-300"
                          />
                          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                            {hostLabel}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-slate-700" title={imgUrl}>
                            {imgUrl}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={submitting || !title.trim()}
                onClick={async () => {
                  if (!scanResult) return;
                  try {
                    const blob = await exportScanToExcel({
                      sourceUrl: scanResult.finalUrl,
                      sourceListingId: scanResult.normalized.sourceListingId,
                      adapterName: scanResult.adapterName,
                      title: title.trim(),
                      transactionType,
                      propertyTypeCode,
                      priceVnd:
                        priceVndInput.trim() === ""
                          ? null
                          : Math.round(Number(priceVndInput)),
                      areaSqm:
                        areaSqmInput.trim() === ""
                          ? null
                          : Number(areaSqmInput),
                      province: province.trim() || null,
                      district: district.trim() || null,
                      ward: ward.trim() || null,
                      fullAddress: fullAddress.trim() || null,
                      notes: notes.trim() || null,
                      imageUrls:
                        selectedImageUrls.length > 0
                          ? selectedImageUrls
                          : scanResult.normalized.imageUrls,
                      rawExtracted: scanResult.extracted as unknown as Record<
                        string,
                        unknown
                      >,
                      evidence: Array.isArray(
                        (
                          scanResult.extracted as unknown as {
                            evidence?: unknown[];
                          }
                        )?.evidence,
                      )
                        ? (
                            scanResult.extracted as unknown as {
                              evidence: unknown[];
                            }
                          ).evidence
                        : [],
                    });
                    const dlUrl = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = dlUrl;
                    a.download = `RealEstate_Scan_${new Date().toISOString().slice(0, 10)}.xlsx`;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    URL.revokeObjectURL(dlUrl);
                  } catch (err) {
                    setSubmitError(
                      err instanceof Error
                        ? err.message
                        : "Không thể xuất file Excel.",
                    );
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
              >
                Xuất Excel (.xlsx)
              </button>
              <button
                type="button"
                onClick={handleReset}
                disabled={submitting}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Hủy bỏ
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <PlusCircle className="h-3.5 w-3.5" />
                )}
                Xác nhận tạo BĐS mới
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
