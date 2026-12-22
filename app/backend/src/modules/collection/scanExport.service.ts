import ExcelJS from "exceljs";

export interface ScanExportEvidenceItem {
  field: string;
  value: string | null;
  method: string;
  sourceLocation?: string;
}

export interface ScanExportPayload {
  sourceUrl: string;
  canonicalUrl?: string | null;
  sourceWebsite?: string | null;
  sourceListingId?: string | null;
  adapterName?: string | null;
  title: string;
  transactionType?: string | null;
  propertyTypeCode?: string | null;
  priceVnd?: number | string | null;
  areaSqm?: number | string | null;
  province?: string | null;
  district?: string | null;
  ward?: string | null;
  fullAddress?: string | null;
  notes?: string | null;
  imageUrls?: string[];
  rawExtracted?: Record<string, unknown> | null;
  evidence?: ScanExportEvidenceItem[];
}

const VALID_TRANSACTION_TYPES = new Set(["SALE", "RENT"]);
const VALID_PROPERTY_TYPE_CODES = new Set([
  "TOWNHOUSE",
  "APARTMENT",
  "LAND",
  "VILLA",
  "OFFICE",
  "SHOPHOUSE",
  "WAREHOUSE",
  "OTHER",
]);

function sanitizeFormulaCell(val: string | null | undefined): string {
  const s = val ?? "";
  if (/^[=+\-@\t\r]/.test(s)) {
    return `'${s}`;
  }
  return s;
}

function parsePositiveNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const num = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
}

/**
 * Generates a 4-sheet .xlsx workbook directly compatible with /collection/import
 * (Import Wizard auto-maps Sheet 1 "Properties" including "Link ảnh" via WP-IMAGE-01F).
 * Preserves original extracted values separately and never fabricates missing business fields.
 */
export async function buildScanExportWorkbook(
  payload: ScanExportPayload,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "RealEstateManagement";
  wb.created = new Date();
  const scanTs = new Date().toISOString();
  const images = payload.imageUrls ?? [];
  const warnings: string[] = [];

  const rawTx =
    typeof payload.transactionType === "string"
      ? payload.transactionType.trim().toUpperCase()
      : "";
  let normalizedTxLabel = "";
  if (!rawTx) {
    warnings.push("Thiếu loại giao dịch (transactionType)");
  } else if (!VALID_TRANSACTION_TYPES.has(rawTx)) {
    warnings.push(`Loại giao dịch không hợp lệ: "${payload.transactionType}"`);
  } else {
    normalizedTxLabel = rawTx === "RENT" ? "Cho thuê" : "Bán";
  }

  const rawPropType =
    typeof payload.propertyTypeCode === "string"
      ? payload.propertyTypeCode.trim().toUpperCase()
      : "";
  let normalizedPropType = "";
  if (!rawPropType) {
    warnings.push("Thiếu loại hình BĐS (propertyTypeCode)");
  } else if (!VALID_PROPERTY_TYPE_CODES.has(rawPropType)) {
    warnings.push(`Loại hình BĐS không hợp lệ: "${payload.propertyTypeCode}"`);
  } else {
    normalizedPropType = rawPropType;
  }

  const normalizedPriceVnd = parsePositiveNumber(payload.priceVnd);
  if (
    payload.priceVnd !== null &&
    payload.priceVnd !== undefined &&
    payload.priceVnd !== "" &&
    normalizedPriceVnd === null
  ) {
    warnings.push(`Giá bán (VND) không hợp lệ: "${String(payload.priceVnd)}"`);
  }

  const normalizedAreaSqm = parsePositiveNumber(payload.areaSqm);
  if (
    payload.areaSqm !== null &&
    payload.areaSqm !== undefined &&
    payload.areaSqm !== "" &&
    normalizedAreaSqm === null
  ) {
    warnings.push(`Diện tích (m²) không hợp lệ: "${String(payload.areaSqm)}"`);
  }

  const pricePerSqm =
    normalizedPriceVnd !== null && normalizedAreaSqm !== null
      ? Math.round(normalizedPriceVnd / normalizedAreaSqm)
      : null;

  const rawExt = payload.rawExtracted ?? null;

  // Sheet 1 — Properties (Import Wizard-compatible headers)
  const wsProps = wb.addWorksheet("Properties");
  wsProps.columns = [
    { header: "Tiêu đề", key: "title", width: 42 },
    { header: "Loại giao dịch", key: "transactionType", width: 16 },
    { header: "Loại hình", key: "propertyTypeCode", width: 18 },
    { header: "Giá bán", key: "priceVnd", width: 18 },
    { header: "Giá/m²", key: "pricePerSqm", width: 16 },
    { header: "Diện tích", key: "areaSqm", width: 12 },
    { header: "Địa chỉ", key: "fullAddress", width: 38 },
    { header: "Phường/Xã", key: "ward", width: 20 },
    { header: "Quận/Huyện", key: "district", width: 20 },
    { header: "Tỉnh/Thành", key: "province", width: 20 },
    { header: "Ghi chú", key: "notes", width: 45 },
    { header: "Link nguồn", key: "sourceUrl", width: 45 },
    { header: "Link ảnh", key: "imageUrls", width: 55 },
    { header: "Mã nguồn", key: "sourceListingId", width: 18 },
    { header: "Website nguồn", key: "sourceWebsite", width: 22 },
    { header: "Adapter", key: "adapterName", width: 24 },
    { header: "Thời điểm quét", key: "scanTs", width: 24 },
    { header: "Số ảnh", key: "imageCount", width: 10 },
    { header: "Trạng thái quyền ảnh", key: "imagePerm", width: 24 },
    { header: "Giá gốc trích xuất", key: "rawPriceText", width: 20 },
    { header: "Diện tích gốc trích xuất", key: "rawAreaText", width: 20 },
    { header: "Cảnh báo dữ liệu", key: "warnings", width: 45 },
  ];
  wsProps.addRow({
    title: sanitizeFormulaCell(payload.title),
    transactionType: normalizedTxLabel,
    propertyTypeCode: normalizedPropType,
    priceVnd: normalizedPriceVnd ?? "",
    pricePerSqm: pricePerSqm ?? "",
    areaSqm: normalizedAreaSqm ?? "",
    fullAddress: sanitizeFormulaCell(payload.fullAddress),
    ward: sanitizeFormulaCell(payload.ward),
    district: sanitizeFormulaCell(payload.district),
    province: sanitizeFormulaCell(payload.province),
    notes: sanitizeFormulaCell(payload.notes),
    sourceUrl: payload.canonicalUrl || payload.sourceUrl,
    imageUrls: images.join(" | "),
    sourceListingId: payload.sourceListingId ?? "",
    sourceWebsite: payload.sourceWebsite ?? "",
    adapterName: payload.adapterName ?? "",
    scanTs,
    imageCount: images.length,
    imagePerm: images.length > 0 ? "PERMISSION_REQUIRED" : "NONE",
    rawPriceText:
      rawExt && typeof rawExt.priceText === "string" ? rawExt.priceText : "",
    rawAreaText:
      rawExt && typeof rawExt.areaText === "string" ? rawExt.areaText : "",
    warnings: warnings.join("; "),
  });
  wsProps.getRow(1).font = { bold: true };

  // Sheet 2 — Images
  const wsImgs = wb.addWorksheet("Images");
  wsImgs.columns = [
    { header: "Mã nguồn", key: "sourceId", width: 18 },
    { header: "Tiêu đề BĐS", key: "title", width: 36 },
    { header: "Link nguồn", key: "sourceUrl", width: 40 },
    { header: "URL ảnh", key: "imageUrl", width: 55 },
    { header: "Thứ tự", key: "order", width: 10 },
    { header: "Trạng thái quyền", key: "perm", width: 22 },
    { header: "Trạng thái hiển thị", key: "display", width: 22 },
    { header: "Thời điểm phát hiện", key: "discoveredAt", width: 24 },
  ];
  images.forEach((imgUrl, idx) => {
    wsImgs.addRow({
      sourceId: payload.sourceListingId ?? "",
      title: payload.title,
      sourceUrl: payload.sourceUrl,
      imageUrl: imgUrl,
      order: idx + 1,
      perm: "PERMISSION_REQUIRED",
      display: "BLOCKED_UNTIL_VERIFIED",
      discoveredAt: scanTs,
    });
  });
  wsImgs.getRow(1).font = { bold: true };

  // Sheet 3 — Source Evidence
  const wsEv = wb.addWorksheet("Source Evidence");
  wsEv.columns = [
    { header: "Mã nguồn", key: "sourceId", width: 18 },
    { header: "Trường dữ liệu", key: "field", width: 22 },
    { header: "Giá trị trích xuất", key: "value", width: 45 },
    { header: "Phương thức", key: "method", width: 18 },
    { header: "Vị trí nguồn", key: "location", width: 32 },
  ];
  for (const ev of payload.evidence ?? []) {
    wsEv.addRow({
      sourceId: payload.sourceListingId ?? "",
      field: ev.field,
      value: ev.value ?? "",
      method: ev.method,
      location: ev.sourceLocation ?? "",
    });
  }
  wsEv.getRow(1).font = { bold: true };

  // Sheet 4 — Import Instructions
  const wsInst = wb.addWorksheet("Import Instructions");
  wsInst.columns = [
    { header: "Mục", key: "topic", width: 28 },
    { header: "Hướng dẫn", key: "detail", width: 80 },
  ];
  wsInst.addRows([
    {
      topic: "Sheet nhập dữ liệu",
      detail:
        "Chọn sheet 'Properties' khi tải file này lên /collection/import. Các cột đã chuẩn hóa để Import Wizard tự nhận diện.",
    },
    {
      topic: "Cột hình ảnh (Link ảnh)",
      detail:
        "Chứa danh sách URL ảnh phân cách bằng dấu '|'. Import Wizard tự động đăng ký vào property_images với trạng thái mặc định PERMISSION_REQUIRED.",
    },
    {
      topic: "Bảo toàn nguồn gốc & quyền",
      detail:
        "URL nguồn được lưu vào source_records. Ảnh bên ngoài không tự động hiển thị hoặc dùng cho Marketing cho đến khi được xác minh quyền.",
    },
  ]);
  wsInst.getRow(1).font = { bold: true };

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

/**
 * WP-WEB-02 (L2): Generates a unified 4-sheet .xlsx workbook for multiple
 * listing cards (bounded 1..50 items), directly compatible with /collection/import.
 */
export async function buildBatchScanExportWorkbook(
  items: ScanExportPayload[],
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "RealEstateManagement";
  wb.created = new Date();
  const scanTs = new Date().toISOString();

  const wsProps = wb.addWorksheet("Properties");
  wsProps.columns = [
    { header: "Tiêu đề", key: "title", width: 42 },
    { header: "Loại giao dịch", key: "transactionType", width: 16 },
    { header: "Loại hình", key: "propertyTypeCode", width: 18 },
    { header: "Giá bán", key: "priceVnd", width: 18 },
    { header: "Giá/m²", key: "pricePerSqm", width: 16 },
    { header: "Diện tích", key: "areaSqm", width: 12 },
    { header: "Địa chỉ", key: "fullAddress", width: 38 },
    { header: "Phường/Xã", key: "ward", width: 20 },
    { header: "Quận/Huyện", key: "district", width: 20 },
    { header: "Tỉnh/Thành", key: "province", width: 20 },
    { header: "Ghi chú", key: "notes", width: 45 },
    { header: "Link nguồn", key: "sourceUrl", width: 45 },
    { header: "Link ảnh", key: "imageUrls", width: 55 },
    { header: "Mã nguồn", key: "sourceListingId", width: 18 },
    { header: "Website nguồn", key: "sourceWebsite", width: 22 },
    { header: "Adapter", key: "adapterName", width: 24 },
    { header: "Thời điểm quét", key: "scanTs", width: 24 },
    { header: "Số ảnh", key: "imageCount", width: 10 },
    { header: "Trạng thái quyền ảnh", key: "imagePerm", width: 24 },
    { header: "Giá gốc trích xuất", key: "rawPriceText", width: 20 },
    { header: "Diện tích gốc trích xuất", key: "rawAreaText", width: 20 },
    { header: "Cảnh báo dữ liệu", key: "warnings", width: 45 },
  ];

  const wsImgs = wb.addWorksheet("Images");
  wsImgs.columns = [
    { header: "Mã nguồn", key: "sourceId", width: 18 },
    { header: "Tiêu đề BĐS", key: "title", width: 36 },
    { header: "Link nguồn", key: "sourceUrl", width: 40 },
    { header: "URL ảnh", key: "imageUrl", width: 55 },
    { header: "Thứ tự", key: "order", width: 10 },
    { header: "Trạng thái quyền", key: "perm", width: 22 },
    { header: "Trạng thái hiển thị", key: "display", width: 22 },
    { header: "Thời điểm phát hiện", key: "discoveredAt", width: 24 },
  ];

  const wsEv = wb.addWorksheet("Source Evidence");
  wsEv.columns = [
    { header: "Mã nguồn", key: "sourceId", width: 18 },
    { header: "Trường dữ liệu", key: "field", width: 22 },
    { header: "Giá trị trích xuất", key: "value", width: 45 },
    { header: "Phương thức", key: "method", width: 18 },
    { header: "Vị trí nguồn", key: "location", width: 32 },
  ];

  for (const payload of items) {
    const images = payload.imageUrls ?? [];
    const warnings: string[] = [];

    const rawTx =
      typeof payload.transactionType === "string"
        ? payload.transactionType.trim().toUpperCase()
        : "";
    let normalizedTxLabel = "";
    if (!rawTx) {
      warnings.push("Thiếu loại giao dịch");
    } else if (!VALID_TRANSACTION_TYPES.has(rawTx)) {
      warnings.push(`Loại giao dịch không hợp lệ: "${payload.transactionType}"`);
    } else {
      normalizedTxLabel = rawTx === "RENT" ? "Cho thuê" : "Bán";
    }

    const rawPropType =
      typeof payload.propertyTypeCode === "string"
        ? payload.propertyTypeCode.trim().toUpperCase()
        : "";
    let normalizedPropType = "";
    if (!rawPropType) {
      warnings.push("Thiếu loại hình BĐS");
    } else if (!VALID_PROPERTY_TYPE_CODES.has(rawPropType)) {
      warnings.push(`Loại hình BĐS không hợp lệ: "${payload.propertyTypeCode}"`);
    } else {
      normalizedPropType = rawPropType;
    }

    const normalizedPriceVnd = parsePositiveNumber(payload.priceVnd);
    const normalizedAreaSqm = parsePositiveNumber(payload.areaSqm);
    const pricePerSqm =
      normalizedPriceVnd !== null && normalizedAreaSqm !== null
        ? Math.round(normalizedPriceVnd / normalizedAreaSqm)
        : null;
    const rawExt = payload.rawExtracted ?? null;

    wsProps.addRow({
      title: sanitizeFormulaCell(payload.title),
      transactionType: normalizedTxLabel,
      propertyTypeCode: normalizedPropType,
      priceVnd: normalizedPriceVnd ?? "",
      pricePerSqm: pricePerSqm ?? "",
      areaSqm: normalizedAreaSqm ?? "",
      fullAddress: sanitizeFormulaCell(payload.fullAddress),
      ward: sanitizeFormulaCell(payload.ward),
      district: sanitizeFormulaCell(payload.district),
      province: sanitizeFormulaCell(payload.province),
      notes: sanitizeFormulaCell(payload.notes),
      sourceUrl: payload.canonicalUrl || payload.sourceUrl,
      imageUrls: images.join(" | "),
      sourceListingId: payload.sourceListingId ?? "",
      sourceWebsite: payload.sourceWebsite ?? "",
      adapterName: payload.adapterName ?? "",
      scanTs,
      imageCount: images.length,
      imagePerm: images.length > 0 ? "PERMISSION_REQUIRED" : "NONE",
      rawPriceText:
        rawExt && typeof rawExt.priceText === "string" ? sanitizeFormulaCell(rawExt.priceText) : "",
      rawAreaText:
        rawExt && typeof rawExt.areaText === "string" ? sanitizeFormulaCell(rawExt.areaText) : "",
      warnings: warnings.join("; "),
    });

    images.forEach((imgUrl, idx) => {
      wsImgs.addRow({
        sourceId: payload.sourceListingId ?? "",
        title: sanitizeFormulaCell(payload.title),
        sourceUrl: payload.sourceUrl,
        imageUrl: imgUrl,
        order: idx + 1,
        perm: "PERMISSION_REQUIRED",
        display: "BLOCKED_UNTIL_VERIFIED",
        discoveredAt: scanTs,
      });
    });

    for (const ev of payload.evidence ?? []) {
      wsEv.addRow({
        sourceId: payload.sourceListingId ?? "",
        field: ev.field,
        value: sanitizeFormulaCell(ev.value),
        method: ev.method,
        location: ev.sourceLocation ?? "",
      });
    }
  }

  wsProps.getRow(1).font = { bold: true };
  wsImgs.getRow(1).font = { bold: true };
  wsEv.getRow(1).font = { bold: true };

  const wsInst = wb.addWorksheet("Import Instructions");
  wsInst.columns = [
    { header: "Mục", key: "topic", width: 28 },
    { header: "Hướng dẫn", key: "detail", width: 80 },
  ];
  wsInst.addRows([
    {
      topic: "Sheet nhập dữ liệu (L2 Batch)",
      detail:
        "Chọn sheet 'Properties' khi tải file này lên /collection/import. Mọi cột đã chuẩn hóa để Import Wizard tự nhận diện.",
    },
    {
      topic: "Cột hình ảnh (Link ảnh)",
      detail:
        "Mọi URL ảnh mặc định mang trạng thái fail-closed PERMISSION_REQUIRED cho đến khi được xác minh quyền.",
    },
  ]);
  wsInst.getRow(1).font = { bold: true };

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
