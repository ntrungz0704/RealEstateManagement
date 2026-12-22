/**
 * Website-specific DOM extraction adapters (WP-EXT-02).
 * Executed ONLY inside the active tab upon explicit user click in popup.
 * Never reads cookies, localStorage tokens, or passwords.
 */
window.__REM_EXTRACT_LISTING__ = function extractListingFromCurrentPage() {
  const url = window.location.href;
  const host = window.location.hostname.toLowerCase();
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
  if (host === "nhatot.com" || host === "www.nhatot.com" || host === "nha.chotot.com") {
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

  // Adapter 2: Batdongsan.com.vn
  if (host === "batdongsan.com.vn" || host === "www.batdongsan.com.vn") {
    const idMatch = window.location.pathname.match(/-pr(\d+)(?:\/|$)/i);
    const sourceListingId = idMatch?.[1] ?? null;
    const title =
      document.querySelector("h1.re__pr-title, h1")?.textContent?.trim() ?? null;
    const addressRaw =
      document.querySelector(".re__pr-short-description")?.textContent?.trim() ??
      null;
    const description =
      document.querySelector(".re__detail-content")?.textContent?.trim() ?? null;

    let priceRaw = null;
    let areaRaw = null;
    document.querySelectorAll(".re__pr-short-info-item").forEach((item) => {
      const label =
        item.querySelector(".title")?.textContent?.trim().toLowerCase() ?? "";
      const val = item.querySelector(".value")?.textContent?.trim() ?? "";
      if (!val) return;
      if (!priceRaw && (label.includes("mức giá") || label.includes("giá"))) {
        priceRaw = val;
      }
      if (!areaRaw && label.includes("diện tích")) {
        areaRaw = val;
      }
    });

    const transactionTypeRaw = window.location.pathname.startsWith("/ban-")
      ? "Bán"
      : window.location.pathname.startsWith("/cho-thue-")
        ? "Cho thuê"
        : null;

    const imageUrls = collectImages(
      Array.from(document.querySelectorAll("img")).map(
        (img) => img.getAttribute("data-src") || img.getAttribute("src"),
      ),
    );

    const warnings = [];
    if (!title) warnings.push("Không tìm thấy tiêu đề tin đăng.");
    if (!priceRaw) warnings.push("Không tìm thấy mức giá.");
    if (!areaRaw) warnings.push("Không tìm thấy diện tích.");

    return {
      supported: true,
      adapterId: "batdongsan-ext-v1",
      adapterName: "Batdongsan.com.vn (Extension)",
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
        propertyTypeRaw: null,
        description,
        imageUrls,
      },
      warnings,
    };
  }

  return {
    supported: false,
    error: `Website "${host}" chưa được hỗ trợ bởi Extension (hiện hỗ trợ: nhatot.com, batdongsan.com.vn).`,
  };
};
