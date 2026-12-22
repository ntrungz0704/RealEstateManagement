/**
 * Website-specific DOM extraction adapters (WP-EXT-02).
 * Executed ONLY inside the active tab upon explicit user click in popup.
 * Never reads cookies, localStorage tokens, or passwords.
 */
window.__REM_EXTRACT_LISTING__ = function extractListingFromCurrentPage() {
  const url = window.location.href;
  const host = window.location.hostname.toLowerCase().trim().replace(/\.+$/, "");
  const protocol = window.location.protocol;

  if (protocol !== "https:") {
    return {
      supported: false,
      error: "Chỉ hỗ trợ trang web công khai sử dụng giao thức HTTPS.",
    };
  }

  const NON_PROPERTY_IMG = /logo|icon|favicon|avatar|banner|sprite|placeholder|\.svg(\?|$)|\.ico(\?|$)/i;
  const collectImages = (urls) => {
    const out = new Set();
    for (const raw of urls) {
      if (!raw || typeof raw !== "string") continue;
      try {
        const u = new URL(raw, url);
        if (u.protocol !== "https:") continue;
        const clean = u.toString();
        if (NON_PROPERTY_IMG.test(clean)) continue;
        out.add(clean);
      } catch {
        // ignore invalid url
      }
    }
    return Array.from(out).slice(0, 20);
  };

  // Adapter 1: Nhà Tốt (nhatot.com / nha.chotot.com)
  if (
    host === "nhatot.com" ||
    host.endsWith(".nhatot.com") ||
    host === "nha.chotot.com"
  ) {
    let ad = null;
    try {
      const nextEl = document.getElementById("__NEXT_DATA__");
      if (nextEl?.textContent) {
        const parsed = JSON.parse(nextEl.textContent);
        ad = parsed?.props?.pageProps?.initialState?.adView?.adInfo?.ad ?? null;
      }
    } catch {
      ad = null;
    }

    const title =
      ad?.subject ??
      document.querySelector("h1")?.textContent?.trim() ??
      null;
    const priceRaw = ad?.price_string ?? null;
    const areaRaw = ad?.size != null ? String(ad.size) : null;
    const addressRaw = ad?.address ?? null;
    const provinceRaw = ad?.region_name ?? null;
    const districtRaw = ad?.area_name ?? null;
    const wardRaw = ad?.ward_name ?? null;
    const transactionTypeRaw =
      ad?.type === "u" ? "Cho thuê" : ad?.type === "s" ? "Bán" : null;
    const propertyTypeRaw = ad?.category_name ?? null;
    const description = ad?.body ?? null;
    const sourceListingId = ad?.list_id != null ? String(ad.list_id) : null;
    const imageUrls = collectImages(
      Array.isArray(ad?.images)
        ? ad.images
        : Array.from(document.querySelectorAll("img")).map(
            (img) => img.getAttribute("src") || img.getAttribute("data-src"),
          ),
    );

    const warnings = [];
    if (!title) warnings.push("Không tìm thấy tiêu đề tin đăng.");
    if (!priceRaw) warnings.push("Không tìm thấy giá bán/thuê.");
    if (!areaRaw) warnings.push("Không tìm thấy diện tích.");
    if (!transactionTypeRaw) warnings.push("Chưa xác định loại giao dịch.");

    return {
      supported: true,
      adapterId: "nhatot-ext-v1",
      adapterName: "Nhà Tốt (Extension)",
      sourceUrl: url,
      extracted: {
        sourceListingId,
        title,
        priceRaw,
        areaRaw,
        addressRaw,
        provinceRaw,
        districtRaw,
        wardRaw,
        transactionTypeRaw,
        propertyTypeRaw,
        description,
        imageUrls,
      },
      warnings,
    };
  }

  // Adapter 2: Batdongsan.com.vn (L1 Full Listing Extraction)
  if (host === "batdongsan.com.vn" || host.endsWith(".batdongsan.com.vn")) {
    const idMatch = window.location.pathname.match(/-pr(\d+)(?:\/|$)/i);
    const sourceListingId = idMatch?.[1] ?? null;
    const title =
      document.querySelector("h1.re__pr-title, h1")?.textContent?.trim() ?? null;

    // Multi-fallback address extraction
    const addressRaw =
      document.querySelector(".re__pr-short-description, span.re__pr-short-description, [class*='short-description']")?.textContent?.trim() ??
      Array.from(document.querySelectorAll("span, div, p"))
        .map((el) => el.textContent?.trim() ?? "")
        .find((t) => t.length > 10 && t.length < 180 && /Phường|Quận|Huyện|TP\.?\s*Hồ Chí Minh|Hà Nội/i.test(t) && t.includes(",")) ??
      null;

    const description =
      document.querySelector(".re__detail-content, .js__pr-description")?.textContent?.trim() ?? null;

    let priceRaw = null;
    let areaRaw = null;
    let bedrooms = null;
    let bathrooms = null;
    let floors = null;
    let frontage = null;
    let direction = null;
    let legalStatus = null;
    let furnitureStatus = null;

    const parseSpecPair = (label, val) => {
      if (!val) return;
      if (!priceRaw && (label.includes("mức giá") || label.includes("khoảng giá") || label === "giá")) priceRaw = val;
      if (!areaRaw && label.includes("diện tích")) areaRaw = val;
      if (!bedrooms && label.includes("phòng ngủ")) bedrooms = val;
      if (!bathrooms && (label.includes("phòng tắm") || label.includes("toilet") || label.includes("vệ sinh"))) bathrooms = val;
      if (!floors && label.includes("số tầng")) floors = val;
      if (!frontage && label.includes("mặt tiền")) frontage = val;
      if (!direction && label.includes("hướng nhà")) direction = val;
      if (!legalStatus && label.includes("pháp lý")) legalStatus = val;
      if (!furnitureStatus && label.includes("nội thất")) furnitureStatus = val;
    };

    document.querySelectorAll(".re__pr-short-info-item, .re__pr-specs-content-item").forEach((item) => {
      const label =
        item.querySelector(".title, .re__pr-specs-content-item-title")?.textContent?.trim().toLowerCase() ?? "";
      const val =
        item.querySelector(".value, .re__pr-specs-content-item-value")?.textContent?.trim() ?? "";
      parseSpecPair(label, val);
    });

    const p = window.location.pathname.toLowerCase();
    const transactionTypeRaw = p.startsWith("/ban-")
      ? "Bán"
      : p.startsWith("/cho-thue-")
        ? "Cho thuê"
        : null;
    const propertyTypeRaw = p.includes("can-ho-chung-cu")
      ? "APARTMENT"
      : p.includes("nha-rieng") || p.includes("nha-mat-pho")
        ? "TOWNHOUSE"
        : p.includes("biet-thu")
          ? "VILLA"
          : p.includes("dat")
            ? "LAND"
            : null;

    const imageUrls = collectImages(
      Array.from(document.querySelectorAll("img")).map(
        (img) => img.getAttribute("data-src") || img.getAttribute("src"),
      ),
    );

    const specsSummary = [
      bedrooms ? `Phòng ngủ: ${bedrooms}` : null,
      bathrooms ? `Phòng tắm: ${bathrooms}` : null,
      floors ? `Số tầng: ${floors}` : null,
      frontage ? `Mặt tiền: ${frontage}` : null,
      direction ? `Hướng: ${direction}` : null,
      legalStatus ? `Pháp lý (nguồn): ${legalStatus}` : null,
      furnitureStatus ? `Nội thất: ${furnitureStatus}` : null,
    ].filter(Boolean);

    const evidence = {
      title: title ? "FOUND" : "NOT_FOUND",
      priceRaw: priceRaw ? "FOUND" : "NOT_FOUND",
      areaRaw: areaRaw ? "FOUND" : "NOT_FOUND",
      addressRaw: addressRaw ? "FOUND" : "NOT_FOUND",
      transactionTypeRaw: transactionTypeRaw ? "FOUND" : "NOT_FOUND",
      propertyTypeRaw: propertyTypeRaw ? "FOUND" : "NOT_FOUND",
      bedrooms: bedrooms ? "FOUND" : "NOT_FOUND",
      bathrooms: bathrooms ? "FOUND" : "NOT_FOUND",
      legalStatus: legalStatus ? "FOUND" : "NOT_FOUND",
      furnitureStatus: furnitureStatus ? "FOUND" : "NOT_FOUND",
      description: description ? "FOUND" : "NOT_FOUND",
    };

    const warnings = [];
    if (!title) warnings.push("Không tìm thấy tiêu đề tin đăng.");
    if (!priceRaw) warnings.push("Không tìm thấy mức giá.");
    if (!areaRaw) warnings.push("Không tìm thấy diện tích.");
    if (!addressRaw) warnings.push("Không tìm thấy địa chỉ chi tiết.");

    return {
      supported: true,
      adapterId: "batdongsan-ext-v1",
      adapterName: "Batdongsan.com.vn (Extension L1)",
      sourceUrl: url,
      extracted: {
        sourceListingId,
        title,
        priceRaw,
        areaRaw,
        addressRaw,
        provinceRaw: null,
        districtRaw: null,
        wardRaw: null,
        transactionTypeRaw,
        propertyTypeRaw,
        description: specsSummary.length
          ? `${specsSummary.join(" | ")}\n\n${description ?? ""}`.trim()
          : description,
        imageUrls,
      },
      evidence,
      warnings,
    };
  }

  return {
    supported: false,
    error: `Website "${host}" chưa được hỗ trợ bởi Extension (hiện hỗ trợ: nhatot.com, batdongsan.com.vn).`,
  };
};
