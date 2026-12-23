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

/**
 * WP-WEB-02 (L2): Bounded Listing Page Card Extraction (user-triggered only, default max 20).
 * Extracts currently rendered listing cards on search/category pages without auto-pagination.
 */
window.__REM_EXTRACT_LISTING_PAGE__ = function extractListingPageCards(maxItems = 20) {
  const limit = Math.min(Math.max(Number(maxItems) || 20, 1), 50);
  const url = window.location.href;
  const host = window.location.hostname.toLowerCase().trim().replace(/\.+$/, "");
  if (window.location.protocol !== "https:") {
    return { supported: false, error: "Chỉ hỗ trợ trang HTTPS công khai." };
  }

  const normalizeHref = (href) => {
    if (!href) return null;
    try {
      const u = new URL(href, url);
      return u.protocol === "https:" ? u.toString() : null;
    } catch {
      return null;
    }
  };

  const parsePriceVnd = (txt) => {
    if (!txt) return null;
    const t = txt.toLowerCase().replace(/\s+/g, " ").trim();
    const m = t.match(/(\d+(?:[.,]\d+)?)\s*(tỷ|ty|triệu|trieu|tr)/i);
    if (!m) return null;
    const num = Number(m[1].replace(",", "."));
    if (!Number.isFinite(num) || num <= 0) return null;
    const mult = m[2].startsWith("tỷ") || m[2].startsWith("ty") ? 1e9 : 1e6;
    return Math.round(num * mult);
  };

  const parseAreaSqm = (txt) => {
    if (!txt) return null;
    const m = txt.match(/(\d+(?:[.,]\d+)?)\s*(?:m²|m2|mét)/i);
    if (!m) return null;
    const num = Number(m[1].replace(",", "."));
    return Number.isFinite(num) && num > 0 ? num : null;
  };

  const splitAddress = (addr, pageUrl) => {
    if (!addr) return { ward: null, district: null, province: null };
    const clean = addr.trim();
    // Pattern: "Q. Bình Thạnh (P. Bình Lợi Trung mới)" or "TP. Thủ Đức (P. Tam Bình mới)"
    const parenMatch = clean.match(/^([^(]+?)\s*\(([^)]+)\)$/);
    if (parenMatch) {
      const district = parenMatch[1].trim();
      const ward = parenMatch[2].replace(/\s*mới$/i, "").trim();
      const uLower = (pageUrl || "").toLowerCase();
      const province = uLower.includes("tp-hcm") || uLower.includes("ho-chi-minh")
        ? "TP. Hồ Chí Minh"
        : uLower.includes("ha-noi")
          ? "Hà Nội"
          : uLower.includes("da-nang")
            ? "Đà Nẵng"
            : null;
      return { ward, district, province };
    }
    const parts = clean.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length === 1) {
      const uLower = (pageUrl || "").toLowerCase();
      const province = uLower.includes("tp-hcm") || uLower.includes("ho-chi-minh")
        ? "TP. Hồ Chí Minh"
        : uLower.includes("ha-noi")
          ? "Hà Nội"
          : null;
      return { ward: null, district: parts[0], province };
    }
    const province = parts.length >= 1 ? parts[parts.length - 1] : null;
    const district = parts.length >= 2 ? parts[parts.length - 2] : null;
    const ward = parts.length >= 3 ? parts[parts.length - 3] : null;
    return { ward, district, province };
  };

  const seenKeys = new Set();
  const items = [];
  let failedCards = 0;

  // Batdongsan.com.vn listing cards
  if (host === "batdongsan.com.vn" || host.endsWith(".batdongsan.com.vn")) {
    const cards = Array.from(
      document.querySelectorAll(".js__card, .re__card-full, [prid]"),
    );
    for (const card of cards) {
      if (items.length >= limit) break;
      try {
        const linkEl = card.querySelector("a.js__product-link-for-product-id, a[href*='-pr']");
        const sourceUrl = normalizeHref(linkEl?.getAttribute("href"));
        if (!sourceUrl) continue;

        const idMatch = sourceUrl.match(/-pr(\d+)(?:\/|$)/i);
        const listingId = idMatch?.[1] ?? null;
        const dedupeKey = listingId ? `bds:${listingId}` : sourceUrl.split("?")[0];
        if (seenKeys.has(dedupeKey)) continue;
        seenKeys.add(dedupeKey);

        const title =
          card.querySelector(".pr-title, .js__card-title, h3")?.textContent?.trim() ??
          linkEl?.getAttribute("title")?.trim() ??
          "";
        if (!title) continue;

        const cardText = card.textContent ?? "";
        const priceText =
          card.querySelector(".re__card-config-price")?.textContent?.trim() ??
          cardText.match(/\d+(?:[.,]\d+)?\s*(?:tỷ|triệu(?:\/tháng)?)/i)?.[0] ??
          null;
        const areaText =
          card.querySelector(".re__card-config-area")?.textContent?.trim() ??
          cardText.match(/\d+(?:[.,]\d+)?\s*(?:m²|m2)/i)?.[0] ??
          null;
        const address =
          card.querySelector(".re__card-location span:last-child, .re__card-location")?.textContent?.trim()?.replace(/^·\s*/, "") ?? null;
        const { ward, district, province } = splitAddress(address, url);

        const imgEl = card.querySelector("img");
        const imgUrl = normalizeHref(
          imgEl?.getAttribute("data-src") || imgEl?.getAttribute("src"),
        );
        const pathLower = new URL(sourceUrl).pathname.toLowerCase();
        const transactionType = pathLower.startsWith("/cho-thue-")
          ? "RENT"
          : pathLower.startsWith("/ban-")
            ? "SALE"
            : null;
        const propertyTypeCode = pathLower.includes("can-ho-chung-cu")
          ? "APARTMENT"
          : pathLower.includes("nha-rieng") || pathLower.includes("nha-mat-pho")
            ? "TOWNHOUSE"
            : pathLower.includes("biet-thu")
              ? "VILLA"
              : pathLower.includes("dat")
                ? "LAND"
                : null;

        items.push({
          sourceListingId: listingId,
          sourceUrl: sourceUrl.split("?")[0],
          sourceWebsite: "batdongsan.com.vn",
          adapterName: "Batdongsan.com.vn (L2)",
          title,
          transactionType,
          propertyTypeCode,
          priceVnd: parsePriceVnd(priceText),
          areaSqm: parseAreaSqm(areaText),
          fullAddress: address,
          ward,
          district,
          province,
          notes: [priceText ? `Giá gốc: ${priceText}` : null, areaText ? `DT gốc: ${areaText}` : null]
            .filter(Boolean)
            .join(" | "),
          imageUrls: imgUrl ? [imgUrl] : [],
          rawExtracted: { priceText, areaText },
        });
      } catch {
        failedCards += 1;
      }
    }
    return {
      supported: true,
      adapterName: "Batdongsan.com.vn (L2)",
      items,
      failedCards,
      limit,
    };
  }

  // Nhà Tốt / Chợ Tốt Nhà listing cards
  if (host === "nhatot.com" || host.endsWith(".nhatot.com") || host === "nha.chotot.com") {
    const links = Array.from(document.querySelectorAll("a[href*='.htm']"));
    for (const linkEl of links) {
      if (items.length >= limit) break;
      try {
        const sourceUrl = normalizeHref(linkEl.getAttribute("href"));
        if (!sourceUrl || seenUrls.has(sourceUrl)) continue;
        const title =
          linkEl.querySelector("h3, [class*='AdTitle']")?.textContent?.trim() ??
          linkEl.getAttribute("title")?.trim() ??
          "";
        if (!title || title.length < 8) continue;
        seenUrls.add(sourceUrl);

        const idMatch = sourceUrl.match(/\/(\d+)\.htm/i);
        const priceText =
          linkEl.querySelector("[class*='AdPrice'], [class*='price']")?.textContent?.trim() ?? null;
        const imgEl = linkEl.querySelector("img");
        const imgUrl = normalizeHref(
          imgEl?.getAttribute("data-src") || imgEl?.getAttribute("src"),
        );

        items.push({
          sourceListingId: idMatch?.[1] ?? null,
          sourceUrl,
          sourceWebsite: host,
          adapterName: "Nhà Tốt (L2)",
          title,
          transactionType: null,
          propertyTypeCode: null,
          priceVnd: null,
          areaSqm: null,
          fullAddress: null,
          notes: priceText ? `Giá: ${priceText}` : null,
          imageUrls: imgUrl ? [imgUrl] : [],
          rawExtracted: { priceText },
        });
      } catch {
        failedCards += 1;
      }
    }
    return {
      supported: true,
      adapterName: "Nhà Tốt (L2)",
      items,
      failedCards,
      limit,
    };
  }

  return {
    supported: false,
    error: `Website "${host}" chưa hỗ trợ quét danh sách L2 (hiện hỗ trợ: batdongsan.com.vn, nhatot.com).`,
  };
};

/**
 * WP-WEB-03 (L3): Find next pagination URL on current listing page (bounded, safe).
 */
window.__REM_FIND_NEXT_PAGE_URL__ = function findNextPageUrl() {
  const cur = new URL(window.location.href);
  const host = cur.hostname.toLowerCase().trim().replace(/\.+$/, "");

  // Check explicit next-page anchor
  const nextAnchor =
    document.querySelector('a[rel="next"]') ??
    document.querySelector(".re__pagination-icon[href]") ??
    Array.from(document.querySelectorAll("a[href]")).find((a) => {
      const t = (a.textContent ?? "").trim().toLowerCase();
      return t === "trang sau" || t === "tiếp" || t === ">" || t === "»";
    });
  if (nextAnchor) {
    try {
      const next = new URL(nextAnchor.getAttribute("href"), cur);
      if (next.protocol === "https:" && next.href !== cur.href) {
        return next.href;
      }
    } catch {
      // fall through
    }
  }

  // Batdongsan.com.vn pattern: /nha-dat-ban -> /nha-dat-ban/p2 -> /nha-dat-ban/p3
  if (host === "batdongsan.com.vn" || host.endsWith(".batdongsan.com.vn")) {
    const m = cur.pathname.match(/^(.*?)(?:\/p(\d+))?\/?$/);
    if (m) {
      const base = m[1] || cur.pathname;
      const nextPage = (m[2] ? Number(m[2]) : 1) + 1;
      cur.pathname = `${base}/p${nextPage}`;
      return cur.href;
    }
  }

  // NhaTot / generic ?page=N pattern
  const curPage = Number(cur.searchParams.get("page") || "1");
  cur.searchParams.set("page", String(curPage + 1));
  return cur.href;
};

/**
 * Detect current page number, total pages visible in pagination, and cards on current page.
 */
window.__REM_DETECT_PAGINATION__ = function detectPaginationInfo() {
  const cur = new URL(window.location.href);
  const pMatch = cur.pathname.match(/\/p(\d+)(?:\/|$)/);
  const currentPage = pMatch
    ? Number(pMatch[1])
    : Number(cur.searchParams.get("page") || "1");

  const pageNumbers = new Set([currentPage]);
  document
    .querySelectorAll(
      ".re__pagination-number, [class*='pagination'] a, [class*='Pagination'] a, nav[aria-label*='page' i] a",
    )
    .forEach((el) => {
      const txt = (el.textContent ?? "").replace(/[.,\s]/g, "");
      if (/^\d+$/.test(txt)) {
        const n = Number(txt);
        if (n > 0 && n < 100000) pageNumbers.add(n);
      }
    });

  const maxPage = Math.max(...Array.from(pageNumbers));
  const cardsOnPage = document.querySelectorAll(
    ".js__card, .re__card-full, [prid], a[href*='.htm'] h3",
  ).length;

  return {
    currentPage,
    detectedTotalPages: maxPage,
    cardsOnPage,
  };
};
