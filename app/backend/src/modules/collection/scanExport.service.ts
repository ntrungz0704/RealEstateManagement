import ExcelJS from "exceljs";

export interface ScanExportPayload {
  sourceUrl: string;
  canonicalUrl?: string | null;
  sourceWebsite?: string | null;
  sourceListingId?: string | null;
  adapterName?: string | null;
  title: string;
  transactionType: "SALE" | "RENT";
  propertyTypeCode: string;
  priceVnd?: number | null;
  areaSqm?: number | null;
  province?: string | null;
  district?: string | null;
  ward?: string | null;
  fullAddress?: string | null;
  notes?: string | null;
  imageUrls?: string[];
  evidence?: Array<{
    field: string;
    value: string | null;
    method: string;
    sourceLocation?: string;
  }>;
}

/**
 * Generates a 4-sheet .xlsx workbook directly compatible with /collection/import
 * (Import Wizard auto-maps Sheet 1 "Properties" including "Link ảnh" via WP-IMAGE-01F).
 */
export async function buildScanExportWorkbook(
  payload: ScanExportPayload,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "RealEstateManagement";
  wb.created = new Date();
  const scanTs = new Date().toISOString();
  const images = payload.imageUrls ?? [];
  const pricePerSqm =
    payload.priceVnd && payload.areaSqm && payload.areaSqm > 0
      ? Math.round(payload.priceVnd / payload.areaSqm)
      : null;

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
  ];
  wsProps.addRow({
    title: payload.title,
    transactionType: payload.transactionType === "RENT" ? "Cho thuê" : "Bán",
    propertyTypeCode: payload.propertyTypeCode,
    priceVnd: payload.priceVnd ?? "",
    pricePerSqm: pricePerSqm ?? "",
    areaSqm: payload.areaSqm ?? "",
    fullAddress: payload.fullAddress ?? "",
    ward: payload.ward ?? "",
    district: payload.district ?? "",
    province: payload.province ?? "",
    notes: payload.notes ?? "",
    sourceUrl: payload.canonicalUrl || payload.sourceUrl,
    imageUrls: images.join(" | "),
    sourceListingId: payload.sourceListingId ?? "",
    sourceWebsite: payload.sourceWebsite ?? "",
    adapterName: payload.adapterName ?? "",
    scanTs,
    imageCount: images.length,
    imagePerm: images.length > 0 ? "PERMISSION_REQUIRED" : "NONE",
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
