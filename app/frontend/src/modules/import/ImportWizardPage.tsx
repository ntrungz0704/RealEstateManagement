import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { PageContainer } from "../../components/layout/PageContainer";
import { PageHeader } from "../../components/layout/PageHeader";
import { createSource } from "../source/source.api";
import {
  downloadErrorReportApi,
  executeImportApi,
  parseImportFileApi,
  previewImportApi,
  type ImportExecutionResponse,
  type ImportPreviewResponse,
  type ParsedImportResponse,
} from "./import.api";

interface SourceItem {
  id: string;
  name: string;
  sourceType: string;
  isActive?: boolean;
}

interface CustomFieldDef {
  fieldKey: string;
  fieldLabel: string;
  valueType: string;
}

interface PropertyTypeDef {
  code: string;
  displayName: string;
  customFields: CustomFieldDef[];
}

const TARGET_FIELD_OPTIONS = [
  { value: "", label: "-- Bỏ qua cột này --" },
  { value: "title", label: "Tiêu đề BĐS (*)" },
  { value: "transactionType", label: "Loại giao dịch (SALE/RENT)" },
  { value: "propertyTypeCode", label: "Loại hình BĐS" },
  { value: "priceVnd", label: "Giá (VND)" },
  { value: "areaSqm", label: "Diện tích (m²)" },
  { value: "addressLine", label: "Địa chỉ chi tiết" },
  { value: "ward", label: "Phường / Xã" },
  { value: "district", label: "Quận / Huyện" },
  { value: "province", label: "Tỉnh / Thành phố" },
  { value: "availabilityStatus", label: "Trạng thái nguồn hàng" },
  { value: "verificationStatus", label: "Trạng thái xác minh" },
  { value: "notes", label: "Ghi chú" },
  { value: "externalUrl", label: "Link nguồn (URL)" },
];

type WizardStep = 1 | 2 | 3 | 4;

export function ImportWizardPage() {
  const [step, setStep] = useState<WizardStep>(1);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedSourceId, setSelectedSourceId] = useState<string>("");
  const [defaultPropertyTypeCode, setDefaultPropertyTypeCode] =
    useState<string>("TOWNHOUSE");
  const [parsed, setParsed] = useState<ParsedImportResponse | null>(null);
  const [mappings, setMappings] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<ImportPreviewResponse | null>(null);
  const [execution, setExecution] = useState<ImportExecutionResponse | null>(
    null,
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const sourcesQuery = useQuery<{ items: SourceItem[] }>({
    queryKey: ["import-sources"],
    queryFn: async () => {
      const res = await fetch("/api/v1/sources?pageSize=100", {
        credentials: "include",
      });
      const json = (await res.json()) as {
        ok?: boolean;
        data?: SourceItem[] | { items: SourceItem[] };
      };

      if (!res.ok || json.ok === false || !json.data) {
        throw new Error("Không thể tải danh sách nguồn hàng.");
      }
      if (Array.isArray(json.data)) {
        return { items: json.data };
      }
      return json.data;
    },
  });

  const propertyTypesQuery = useQuery<{ items: PropertyTypeDef[] }>({
    queryKey: ["import-property-types"],
    queryFn: async () => {
      const res = await fetch("/api/v1/property-types", {
        credentials: "include",
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: PropertyTypeDef[] | { items?: PropertyTypeDef[] };
      };

      if (!res.ok || !json.ok || !json.data) {
        return { items: [] };
      }
      if (Array.isArray(json.data)) {
        return { items: json.data };
      }
      return {
        items: Array.isArray(json.data.items) ? json.data.items : [],
      };
    },
  });

  const propertyTypeItems = propertyTypesQuery.data?.items ?? [];
  const selectedTypeDef = propertyTypeItems.find(
    (t) => t.code === defaultPropertyTypeCode,
  );
  const availableCustomFields = selectedTypeDef?.customFields ?? [];

  const handlePropertyTypeChange = (nextCode: string) => {
    setDefaultPropertyTypeCode(nextCode);
    const nextDef = propertyTypesQuery.data?.items.find(
      (t) => t.code === nextCode,
    );
    const validCustomKeys = new Set(
      (nextDef?.customFields ?? []).map((cf) => `custom:${cf.fieldKey}`),
    );
    setMappings((prev) => {
      const cleaned: Record<string, string> = {};
      for (const [col, target] of Object.entries(prev)) {
        if (target.startsWith("custom:") && !validCustomKeys.has(target)) {
          cleaned[col] = "";
        } else {
          cleaned[col] = target;
        }
      }
      return cleaned;
    });
  };

  const queryClient = useQueryClient();
  const [creatingQuickSource, setCreatingQuickSource] = useState(false);

  const handleQuickCreateUrlSource = async () => {
    setErrorMsg(null);
    setCreatingQuickSource(true);
    try {
      const created = await createSource({
        name: "Thu thập từ URL / Extension",
        sourceType: "WEBSITE",
        trustScore: 3,
        isActive: true,
        notes: "Nguồn thu thập tự động từ trình duyệt / Extension.",
      });
      await queryClient.invalidateQueries({ queryKey: ["sources", "import-select"] });
      setSelectedSourceId(created.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không thể tạo nguồn hàng mới.");
    } finally {
      setCreatingQuickSource(false);
    }
  };

  const handleParse = async () => {
    if (!selectedFile) {
      setErrorMsg("Vui lòng chọn tệp .xlsx hoặc .csv.");
      return;
    }
    if (!selectedSourceId) {
      setErrorMsg("Vui lòng chọn nguồn hàng trước khi tiếp tục.");
      return;
    }
    setErrorMsg(null);
    setIsLoading(true);
    try {
      const res = await parseImportFileApi(selectedFile);
      setParsed(res);
      setMappings(res.suggestedMappings);
      setStep(2);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Lỗi đọc tệp.");
    } finally {
      setIsLoading(false);
    }
  };

  const handlePreview = async () => {
    if (!parsed) return;
    const hasTitle = Object.values(mappings).includes("title");
    if (!hasTitle) {
      setErrorMsg("Bắt buộc phải ánh xạ một cột vào trường Tiêu đề BĐS (*).");
      return;
    }
    setErrorMsg(null);
    setIsLoading(true);
    try {
      const res = await previewImportApi(
        parsed.uploadId,
        mappings,
        defaultPropertyTypeCode,
      );
      setPreview(res);
      setStep(3);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Lỗi kiểm tra dữ liệu.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleExecute = async () => {
    if (!parsed || !selectedSourceId || isLoading) return;
    setErrorMsg(null);
    setIsLoading(true);
    try {
      const res = await executeImportApi(
        parsed.uploadId,
        selectedSourceId,
        mappings,
        defaultPropertyTypeCode,
      );
      setExecution(res);
      setStep(4);
      void queryClient.invalidateQueries({ queryKey: ["properties"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Lỗi thực thi import.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDownloadErrors = async () => {
    if (!execution || execution.errors.length === 0) return;
    try {
      const blob = await downloadErrorReportApi(execution.errors);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "import-error-report.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Không thể tải báo cáo lỗi.",
      );
    }
  };

  const handleReset = () => {
    setStep(1);
    setSelectedFile(null);
    setParsed(null);
    setMappings({});
    setPreview(null);
    setExecution(null);
    setErrorMsg(null);
  };

  return (
    <PageContainer>
      <div className="space-y-6" data-testid="import-wizard-page">
        <PageHeader
          title="Import Bất động sản từ Excel / CSV (COLL-002)"
          description="Nhập hàng loạt hồ sơ bất động sản, chuẩn hóa giá/diện tích và kiểm tra dữ liệu trước khi lưu."
          actions={
            <Link
              to="/properties"
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Danh sách BĐS
            </Link>
          }
        />

        {/* Stepper */}
        <div className="flex gap-2 border-b border-slate-200 pb-3 text-sm">
          {[
            { id: 1, label: "1. Chọn tệp & Nguồn" },
            { id: 2, label: "2. Ánh xạ cột" },
            { id: 3, label: "3. Xem trước & Kiểm tra" },
            { id: 4, label: "4. Kết quả Import" },
          ].map((item) => (
            <div
              key={item.id}
              className={`rounded-md px-3 py-1.5 font-medium ${
                step === item.id
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              {item.label}
            </div>
          ))}
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {errorMsg}
          </div>
        )}

        {/* Step 1 */}
        {step === 1 && (
          <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
            <div>
              <label
                htmlFor="import-source-select"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Nguồn hàng (*)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  id="import-source-select"
                  value={selectedSourceId}
                  onChange={(e) => setSelectedSourceId(e.target.value)}
                  className="w-full max-w-md rounded-md border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">-- Chọn nguồn hàng --</option>
                  {sourcesQuery.data?.items
                    .filter((s) => s.isActive !== false)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.sourceType})
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  onClick={handleQuickCreateUrlSource}
                  disabled={creatingQuickSource}
                  className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                >
                  {creatingQuickSource ? "Đang tạo..." : "+ Tạo nhanh nguồn URL / Extension"}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="import-file-input"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Tệp Excel (.xlsx) hoặc CSV (.csv) (*)
              </label>
              <input
                id="import-file-input"
                type="file"
                accept=".xlsx,.csv"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="block text-sm text-slate-700"
              />
              {selectedFile && (
                <p className="mt-1 text-xs text-slate-500">
                  Đã chọn: {selectedFile.name} (
                  {(selectedFile.size / 1024).toFixed(1)} KB)
                </p>
              )}
            </div>

            <div className="pt-2">
              <button
                type="button"
                disabled={isLoading}
                onClick={handleParse}
                className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {isLoading ? "Đang đọc tệp..." : "Tiếp tục: Ánh xạ cột"}
              </button>
            </div>
          </div>
        )}

        {/* Step 2 */}
        {step === 2 && parsed && (
          <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
            <div className="text-sm text-slate-600">
              Tệp: <strong>{parsed.fileName}</strong> ({parsed.totalRows} dòng
              dữ liệu). Vui lòng ánh xạ các cột sang trường hệ thống (bắt buộc
              có <strong>Tiêu đề BĐS</strong>).
            </div>

            {Object.values(mappings).includes("propertyTypeCode") ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
                ✓ Hệ thống đã tự động nhận diện đầy đủ cấu trúc tệp Excel (bao gồm cột <strong>Loại hình BĐS</strong> riêng theo từng dòng: Nhà phố, Căn hộ, Biệt thự, Đất nền...). Bạn không cần chọn loại hình mặc định — hãy bấm <strong>Tiếp tục: Xem trước & Kiểm tra</strong> ngay bên dưới!
              </div>
            ) : (
              <div>
                <label
                  htmlFor="import-property-type-select"
                  className="mb-1 block text-sm font-medium text-slate-700"
                >
                  Loại hình BĐS mặc định (chỉ dùng khi tệp không có cột Loại hình)
                </label>
                <select
                  id="import-property-type-select"
                  value={defaultPropertyTypeCode}
                  onChange={(e) => handlePropertyTypeChange(e.target.value)}
                  className="w-full max-w-xs rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
                >
                  {(propertyTypesQuery.data?.items ?? []).length > 0 ? (
                    propertyTypesQuery.data!.items.map((t) => (
                      <option key={t.code} value={t.code}>
                        {t.displayName}
                      </option>
                    ))
                  ) : (
                    <option value="TOWNHOUSE">Nhà phố</option>
                  )}
                </select>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    <th className="px-3 py-2 font-medium text-slate-700">
                      Cột trong tệp
                    </th>
                    <th className="px-3 py-2 font-medium text-slate-700">
                      Trường hệ thống
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {parsed.headers.map((header) => (
                    <tr key={header} className="border-b border-slate-100">
                      <td className="px-3 py-2 font-medium text-slate-900">
                        {header}
                      </td>
                      <td className="px-3 py-2">
                        <select
                          aria-label={`Ánh xạ cột ${header}`}
                          value={mappings[header] ?? ""}
                          onChange={(e) =>
                            setMappings((prev) => ({
                              ...prev,
                              [header]: e.target.value,
                            }))
                          }
                          className="w-full max-w-xs rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
                        >
                          {TARGET_FIELD_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                          {availableCustomFields.map((cf) => (
                            <option
                              key={`custom:${cf.fieldKey}`}
                              value={`custom:${cf.fieldKey}`}
                            >
                              [Tùy chỉnh] {cf.fieldLabel} ({cf.valueType})
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Quay lại
              </button>
              <button
                type="button"
                disabled={isLoading}
                onClick={handlePreview}
                className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {isLoading ? "Đang kiểm tra..." : "Xem trước & Kiểm tra"}
              </button>
            </div>
          </div>
        )}

        {/* Step 3 */}
        {step === 3 && preview && (
          <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap gap-4 text-sm">
              <span>
                Tổng số dòng: <strong>{preview.totalRows}</strong>
              </span>
              <span className="text-emerald-700">
                Hợp lệ: <strong>{preview.validCount}</strong>
              </span>
              <span className="text-red-700">
                Lỗi: <strong>{preview.invalidCount}</strong>
              </span>
            </div>

            {preview.errors.length > 0 && (
              <div className="space-y-2">
                <h2 className="text-sm font-semibold text-red-700">
                  Danh sách lỗi kiểm tra dữ liệu
                </h2>
                <div className="max-h-60 overflow-y-auto rounded-md border border-red-200">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="bg-red-50 text-red-800">
                      <tr>
                        <th className="px-3 py-2">Dòng</th>
                        <th className="px-3 py-2">Cột</th>
                        <th className="px-3 py-2">Giá trị gốc</th>
                        <th className="px-3 py-2">Lỗi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.errors.map((err, idx) => (
                        <tr key={idx} className="border-t border-red-100">
                          <td className="px-3 py-1.5">{err.rowNumber}</td>
                          <td className="px-3 py-1.5">{err.sourceColumn}</td>
                          <td className="px-3 py-1.5">{err.originalValue}</td>
                          <td className="px-3 py-1.5 text-red-700">
                            {err.message}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Quay lại sửa ánh xạ
              </button>
              <button
                type="button"
                disabled={isLoading || preview.validCount === 0}
                onClick={handleExecute}
                className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {isLoading
                  ? "Đang thực thi Import..."
                  : `Thực thi Import (${preview.validCount} dòng hợp lệ)`}
              </button>
            </div>
          </div>
        )}

        {/* Step 4 */}
        {step === 4 && execution && (
          <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold text-slate-900">
              Kết quả Import — Trạng thái: {execution.status}
            </h2>
            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
              <div className="rounded-md bg-slate-50 p-3">
                <div className="text-xs text-slate-500">Tổng số</div>
                <div className="text-lg font-semibold">
                  {execution.totalItems}
                </div>
              </div>
              <div className="rounded-md bg-emerald-50 p-3 text-emerald-800">
                <div className="text-xs">Thành công</div>
                <div className="text-lg font-semibold">
                  {execution.successCount}
                </div>
              </div>
              <div className="rounded-md bg-blue-50 p-3 text-blue-800">
                <div className="text-xs">Tự động gộp</div>
                <div className="text-lg font-semibold">
                  {execution.autoMergedCount}
                </div>
              </div>
              <div className="rounded-md bg-amber-50 p-3 text-amber-800">
                <div className="text-xs">Chờ duyệt trùng</div>
                <div className="text-lg font-semibold">
                  {execution.pendingDuplicateCount}
                </div>
              </div>
              <div className="rounded-md bg-red-50 p-3 text-red-800">
                <div className="text-xs">Lỗi</div>
                <div className="text-lg font-semibold">
                  {execution.errorCount}
                </div>
              </div>
            </div>

            {execution.errors.length > 0 && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleDownloadErrors}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Tải xuống báo cáo lỗi (.csv)
                </button>
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={handleReset}
                className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Import tệp khác
              </button>
              <Link
                to="/properties"
                className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                Xem danh sách BĐS
              </Link>
            </div>
          </div>
        )}
      </div>
    </PageContainer>
  );
}
