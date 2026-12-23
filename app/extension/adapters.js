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

  // Adapter 3: Alonhadat.com.vn (L1)
  if (host === "alonhadat.com.vn" || host.endsWith(".alonhadat.com.vn")) {
    const idMatch = window.location.pathname.match(/-(\d+)\.html$/i);
    const sourceListingId = idMatch?.[1] ?? null;
    const title = document.querySelector("h1")?.textContent?.trim() ?? null;
    const priceRaw = document.querySelector(".price .value, .price")?.textContent?.trim() ?? null;
    const areaRaw = document.querySelector(".square .value, .square")?.textContent?.trim() ?? null;
    const addressRaw = document.querySelector(".address .value, .address")?.textContent?.trim() ?? null;
    const description = document.querySelector(".detail.text-content, .detail")?.textContent?.trim() ?? null;
    const p = window.location.pathname.toLowerCase();
    const transactionTypeRaw = p.includes("cho-thue") ? "Cho thuê" : "Bán";
    const propertyTypeRaw = p.includes("can-ho") || p.includes("chung-cu")
      ? "APARTMENT"
      : p.includes("biet-thu")
        ? "VILLA"
        : p.includes("dat")
          ? "LAND"
          : "TOWNHOUSE";
    const imageUrls = collectImages(
      Array.from(document.querySelectorAll(".images img, .image-list img, img")).map(
        (img) => img.getAttribute("data-src") || img.getAttribute("src"),
      ),
    );
    return {
      supported: true,
      adapterId: "alonhadat-ext-v1",
      adapterName: "Alonhadat.com.vn (Extension L1)",
      sourceUrl: url,
      extracted: {
        sourceListingId, title, priceRaw, areaRaw, addressRaw,
        provinceRaw: null, districtRaw: null, wardRaw: null,
        transactionTypeRaw, propertyTypeRaw, description, imageUrls,
      },
      warnings: [!title ? "Thiếu tiêu đề" : null, !priceRaw ? "Thiếu giá" : null].filter(Boolean),
    };
  }

  // Adapter 4: Mogi.vn (L1)
  if (host === "mogi.vn" || host.endsWith(".mogi.vn")) {
    const idMatch = window.location.pathname.match(/-id(\d+)/i);
    const sourceListingId = idMatch?.[1] ?? null;
    const title = document.querySelector("h1")?.textContent?.trim() ?? null;
    const priceRaw = document.querySelector(".price")?.textContent?.trim() ?? null;
    const addressRaw = document.querySelector(".address")?.textContent?.trim() ?? null;
    const description = document.querySelector(".info-content-body")?.textContent?.trim() ?? null;
    let areaRaw = null;
    document.querySelectorAll(".info-attr").forEach((el) => {
      const t = el.textContent ?? "";
      if (!areaRaw && /diện tích/i.test(t)) {
        areaRaw = t.replace(/diện tích[:\s]*/i, "").trim();
      }
    });
    const p = window.location.pathname.toLowerCase();
    const transactionTypeRaw = p.includes("/thue-") ? "Cho thuê" : "Bán";
    const propertyTypeRaw = p.includes("can-ho") ? "APARTMENT" : p.includes("biet-thu") ? "VILLA" : p.includes("dat") ? "LAND" : "TOWNHOUSE";
    const imageUrls = collectImages(
      Array.from(document.querySelectorAll(".media-item img, img")).map(
        (img) => img.getAttribute("data-src") || img.getAttribute("src"),
      ),
    );
    return {
      supported: true,
      adapterId: "mogi-ext-v1",
      adapterName: "Mogi.vn (Extension L1)",
      sourceUrl: url,
      extracted: {
        sourceListingId, title, priceRaw, areaRaw, addressRaw,
        provinceRaw: null, districtRaw: null, wardRaw: null,
        transactionTypeRaw, propertyTypeRaw, description, imageUrls,
      },
      warnings: [!title ? "Thiếu tiêu đề" : null, !priceRaw ? "Thiếu giá" : null].filter(Boolean),
    };
  }

  // Adapter 5: Homedy.com (L1)
  if (host === "homedy.com" || host.endsWith(".homedy.com")) {
    const idMatch = window.location.pathname.match(/-es(\d+)/i);
    const sourceListingId = idMatch?.[1] ?? null;
    const title = document.querySelector("h1")?.textContent?.trim() ?? null;
    const priceRaw = document.querySelector(".price, [class*='price']")?.textContent?.trim() ?? null;
    const areaRaw = document.querySelector(".acreage, [class*='area']")?.textContent?.trim() ?? null;
    const addressRaw = document.querySelector(".address")?.textContent?.trim() ?? null;
    const description = document.querySelector(".description, .content-des")?.textContent?.trim() ?? null;
    const p = window.location.pathname.toLowerCase();
    const transactionTypeRaw = p.includes("cho-thue") ? "Cho thuê" : "Bán";
    const propertyTypeRaw = p.includes("can-ho") ? "APARTMENT" : p.includes("biet-thu") ? "VILLA" : p.includes("dat") ? "LAND" : "TOWNHOUSE";
    const imageUrls = collectImages(
      Array.from(document.querySelectorAll("img")).map(
        (img) => img.getAttribute("data-src") || img.getAttribute("src"),
      ),
    );
    return {
      supported: true,
      adapterId: "homedy-ext-v1",
      adapterName: "Homedy.com (Extension L1)",
      sourceUrl: url,
      extracted: {
        sourceListingId, title, priceRaw, areaRaw, addressRaw,
        provinceRaw: null, districtRaw: null, wardRaw: null,
        transactionTypeRaw, propertyTypeRaw, description, imageUrls,
      },
      warnings: [!title ? "Thiếu tiêu đề" : null, !priceRaw ? "Thiếu giá" : null].filter(Boolean),
    };
  }

  // Adapter 6: Muaban.net (L1)
  if (host === "muaban.net" || host.endsWith(".muaban.net")) {
    const idMatch = window.location.pathname.match(/-id(\d+)/i);
    const sourceListingId = idMatch?.[1] ?? null;
    const title = document.querySelector("h1")?.textContent?.trim() ?? null;
    const priceRaw = document.querySelector("[class*='price']")?.textContent?.trim() ?? null;
    const addressRaw = document.querySelector("[class*='address']")?.textContent?.trim() ?? null;
    const description = document.querySelector("[class*='description'], [class*='content']")?.textContent?.trim() ?? null;
    const areaMatch = (document.body.textContent ?? "").match(/(\d+(?:[.,]\d+)?)\s*m[²2]/i);
    const areaRaw = areaMatch ? `${areaMatch[1]} m²` : null;
    const p = window.location.pathname.toLowerCase();
    const transactionTypeRaw = p.includes("cho-thue") ? "Cho thuê" : "Bán";
    const propertyTypeRaw = p.includes("can-ho") || p.includes("chung-cu") ? "APARTMENT" : p.includes("dat") ? "LAND" : "TOWNHOUSE";
    const imageUrls = collectImages(
      Array.from(document.querySelectorAll("img")).map(
        (img) => img.getAttribute("data-src") || img.getAttribute("src"),
      ),
    );
    return {
      supported: true,
      adapterId: "muaban-ext-v1",
      adapterName: "Muaban.net (Extension L1)",
      sourceUrl: url,
      extracted: {
        sourceListingId, title, priceRaw, areaRaw, addressRaw,
        provinceRaw: null, districtRaw: null, wardRaw: null,
        transactionTypeRaw, propertyTypeRaw, description, imageUrls,
      },
      warnings: [!title ? "Thiếu tiêu đề" : null, !priceRaw ? "Thiếu giá" : null].filter(Boolean),
    };
  }

  // UNIVERSAL AUTO-PARSER (L1): Works on ANY public HTTPS real-estate website
  // Combines JSON-LD (Schema.org) + OpenGraph + Semantic DOM + Vietnamese RE Heuristics
  const extractUniversalL1 = () => {
    let ldTitle = null;
    let ldPrice = null;
    let ldArea = null;
    let ldAddress = null;
    let ldDesc = null;
    const ldImages = [];

    document.querySelectorAll('script[type="application/ld+json"]').forEach((sc) => {
      try {
        const parsed = JSON.parse(sc.textContent || "");
        const nodes = Array.isArray(parsed) ? parsed : parsed["@graph"] ? parsed["@graph"] : [parsed];
        for (const node of nodes) {
          if (!node || typeof node !== "object") continue;
          if (!ldTitle && typeof node.name === "string" && node.name.length > 8) ldTitle = node.name.trim();
          if (!ldDesc && typeof node.description === "string" && node.description.length > 20) ldDesc = node.description.trim();
          if (node.offers?.price && !ldPrice) ldPrice = String(node.offers.price);
          if (node.floorSize?.value && !ldArea) ldArea = `${node.floorSize.value} m²`;
          if (typeof node.address === "string" && !ldAddress) ldAddress = node.address.trim();
          else if (node.address && typeof node.address === "object" && !ldAddress) {
            const parts = [node.address.streetAddress, node.address.addressLocality, node.address.addressRegion].filter(Boolean);
            if (parts.length) ldAddress = parts.join(", ");
          }
          if (typeof node.image === "string") ldImages.push(node.image);
          else if (Array.isArray(node.image)) {
            node.image.forEach((im) => {
              if (typeof im === "string") ldImages.push(im);
              else if (im?.url) ldImages.push(im.url);
            });
          }
        }
      } catch {
        // ignore invalid JSON-LD
      }
    });

    const ogTitle = document.querySelector('meta[property="og:title"]')?.getAttribute("content")?.trim() ?? null;
    const ogDesc = document.querySelector('meta[property="og:description"]')?.getAttribute("content")?.trim() ?? null;
    const ogImg = document.querySelector('meta[property="og:image"]')?.getAttribute("content")?.trim() ?? null;
    if (ogImg) ldImages.push(ogImg);

    const title = document.querySelector("h1")?.textContent?.trim() || ldTitle || ogTitle || document.title || null;
    const bodyText = (document.body?.innerText || "").slice(0, 25000);

    const priceRaw =
      ldPrice ||
      bodyText.match(/\b\d+(?:[.,]\d+)?\s*(?:tỷ|tỉ|triệu|tr)(?:\s*\/\s*(?:tháng|m²|m2))?\b/i)?.[0] ||
      null;
    const areaRaw =
      ldArea ||
      bodyText.match(/\b\d+(?:[.,]\d+)?\s*(?:m²|m2|mét vuông)\b/i)?.[0] ||
      null;
    const addressRaw =
      ldAddress ||
      Array.from(document.querySelectorAll("span, div, p, li"))
        .map((el) => (el.children.length <= 2 ? (el.textContent?.trim() ?? "") : ""))
        .find((t) => t.length >= 12 && t.length <= 160 && /(?:Phường|Xã|Quận|Huyện|TP\.?\s*Hồ Chí Minh|Hà Nội|Đà Nẵng)/i.test(t) && t.includes(",")) ||
      null;

    const description = ldDesc || ogDesc || null;
    const combined = `${window.location.pathname} ${title || ""}`.toLowerCase();
    const transactionTypeRaw = /cho[- ]?thuê|thuê[- ]/i.test(combined) ? "Cho thuê" : "Bán";
    const propertyTypeRaw = /căn hộ|chung cư|apartment/i.test(combined)
      ? "APARTMENT"
      : /biệt thự|villa/i.test(combined)
        ? "VILLA"
        : /shophouse/i.test(combined)
          ? "SHOPHOUSE"
          : /đất|dat-nen/i.test(combined)
            ? "LAND"
            : "TOWNHOUSE";

    const domImgs = Array.from(document.querySelectorAll("img"))
      .filter((img) => (img.naturalWidth === 0 || img.naturalWidth >= 180))
      .map((img) => img.getAttribute("data-src") || img.getAttribute("src"));
    const imageUrls = collectImages([...ldImages, ...domImgs]);

    const idMatch = window.location.pathname.match(/(\d{5,12})(?:\.html?|\.htm|\/|$)/i);

    return {
      supported: true,
      adapterId: "universal-auto-v1",
      adapterName: `Universal Auto-Parser (${host})`,
      sourceUrl: url,
      extracted: {
        sourceListingId: idMatch?.[1] ?? null,
        title,
        priceRaw,
        areaRaw,
        addressRaw,
        provinceRaw: null,
        districtRaw: null,
        wardRaw: null,
        transactionTypeRaw,
        propertyTypeRaw,
        description,
        imageUrls,
      },
      warnings: [
        !title ? "Thiếu tiêu đề" : null,
        !priceRaw ? "Thiếu giá" : null,
        !areaRaw ? "Thiếu diện tích" : null,
      ].filter(Boolean),
    };
  };

  return extractUniversalL1();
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

  const inferProvince = (text, pageUrl) => {
    const src = `${text || ""} ${pageUrl || ""}`.toLowerCase();
    if (/tp-hcm|ho-chi-minh|hồ chí minh|tphcm|quận\s*([1-9]|1[0-2])\b|q\.\s*([1-9]|1[0-2])\b|thủ đức|bình thạnh|gò vấp|tân bình|tân phú|phú nhuận|bình tân|bình chánh|hóc môn|củ chi|nhà bè|cần giờ/i.test(src)) {
      return "TP. Hồ Chí Minh";
    }
    if (/ha-noi|hà nội|cầu giấy|đống đa|ba đình|hoàn kiếm|tây hồ|thanh xuân|hoàng mai|long biên|hà đông|từ liêm|gia lâm|đông anh|hoài đức/i.test(src)) {
      return "Hà Nội";
    }
    if (/da-nang|đà nẵng|hải châu|sơn trà|ngũ hành sơn|liên chiểu|cẩm lệ/i.test(src)) {
      return "Đà Nẵng";
    }
    return null;
  };

  const splitAddress = (addr, pageUrl) => {
    if (!addr) return { ward: null, district: null, province: inferProvince("", pageUrl) };
    const clean = addr.trim();
    // Pattern: "Q. Bình Thạnh (P. Bình Lợi Trung mới)" or "Quận 9 (P. Long Bình mới)"
    const parenMatch = clean.match(/^([^(]+?)\s*\(([^)]+)\)$/);
    if (parenMatch) {
      const district = parenMatch[1].trim();
      const ward = parenMatch[2].replace(/\s*mới$/i, "").trim();
      return { ward, district, province: inferProvince(clean, pageUrl) };
    }
    const parts = clean.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length === 1) {
      return { ward: null, district: parts[0], province: inferProvince(clean, pageUrl) };
    }
    const last = parts[parts.length - 1];
    const inferred = inferProvince(clean, pageUrl);
    const hasExplicitProvince = /hồ chí minh|hà nội|đà nẵng|bình dương|đồng nai|long an|tỉnh|tp\./i.test(last);
    if (!hasExplicitProvince && inferred) {
      return {
        ward: parts.length >= 2 ? parts[0] : null,
        district: parts[parts.length - 1],
        province: inferred,
      };
    }
    const province = parts.length >= 1 ? parts[parts.length - 1] : inferred;
    const district = parts.length >= 2 ? parts[parts.length - 2] : null;
    const ward = parts.length >= 3 ? parts[parts.length - 3] : null;
    return { ward, district, province };
  };

  const collectCardImages = (card) =>
    Array.from(
      new Set(
        Array.from(card.querySelectorAll(".re__card-image img, img"))
          .map((el) => normalizeHref(el.getAttribute("data-src") || el.getAttribute("src")))
          .filter(
            (u) =>
              Boolean(u) &&
              !/avatar|logo|icon|favicon|sprite|placeholder|\.svg(\?|$)|\.ico(\?|$)/i.test(u),
          ),
      ),
    ).slice(0, 12);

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

        const cardImgUrls = Array.from(
          new Set(
            Array.from(card.querySelectorAll(".re__card-image img, img"))
              .map((el) => normalizeHref(el.getAttribute("data-src") || el.getAttribute("src")))
              .filter(
                (u) =>
                  Boolean(u) &&
                  !/avatar|logo|icon|favicon|sprite|placeholder|\.svg(\?|$)|\.ico(\?|$)/i.test(u),
              ),
          ),
        ).slice(0, 12);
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
                ? "LAND_PLOT"
                : null;
        const snippet = `${title} ${cardText}`;
        const dimMatch = snippet.match(/(\d+(?:[.,]\d+)?)\s*m?\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*m?/i);
        const frontageM =
          snippet.match(/mặt tiền\s*(\d+(?:[.,]\d+)?)\s*m/i)?.[1] ??
          dimMatch?.[1] ??
          null;
        const depthM =
          snippet.match(/(?:chiều sâu|dài)\s*(\d+(?:[.,]\d+)?)\s*m/i)?.[1] ??
          dimMatch?.[2] ??
          null;
        const floorsM = snippet.match(/(\d+)\s*(?:tầng|lầu)/i)?.[1] ?? null;
        const bedroomsM =
          card.querySelector(".re__card-config-bedroom")?.textContent?.match(/(\d+)/)?.[1] ??
          snippet.match(/(\d+)\s*(?:pn|phòng ngủ)/i)?.[1] ??
          null;
        const bathroomsM =
          card.querySelector(".re__card-config-toilet")?.textContent?.match(/(\d+)/)?.[1] ??
          snippet.match(/(\d+)\s*(?:wc|toilet|phòng tắm)/i)?.[1] ??
          null;
        const legalM = snippet.match(/sổ hồng riêng|sổ hồng sẵn|sổ hồng|sổ đỏ|hợp đồng mua bán|hđmb/i)?.[0] ?? null;
        const commissionM =
          snippet.match(/(?:hoa hồng|trích thưởng|hh)\s*:?\s*(\d+(?:[.,]\d+)?\s*(?:%|tr|triệu))/i)?.[1] ??
          null;
        const sellerName =
          card.querySelector(".re__card-published-info-agent-profile-name, [class*='agent-name']")?.textContent?.trim() ??
          null;
        const rawPhoneAttr =
          card.querySelector("[raw], .js__card-phone, [class*='phone']")?.getAttribute("raw") ??
          card.querySelector(".js__card-phone, [class*='phone']")?.textContent ??
          "";
        const phoneMatch =
          `${rawPhoneAttr} ${snippet}`.match(/\b(0(?:3|5|7|8|9)\d[\s.-]?\d{3}[\s.-]?\d{3,4})\b/);
        const sellerPhone = phoneMatch ? phoneMatch[1].replace(/[\s.-]/g, "") : null;
        const parsedPrice = parsePriceVnd(priceText);
        if (!parsedPrice) continue;
        const parsedArea = parseAreaSqm(areaText);
        const pricePerSqmText =
          parsedPrice && parsedArea
            ? `${Math.round((parsedPrice / parsedArea / 1e6) * 10) / 10} tr/m²`
            : null;

        items.push({
          sourceListingId: listingId,
          sourceUrl: sourceUrl.split("?")[0],
          sourceWebsite: "batdongsan.com.vn",
          adapterName: "Batdongsan.com.vn (L2)",
          title,
          transactionType,
          propertyTypeCode,
          priceVnd: parsedPrice,
          pricePerSqmText,
          areaSqm: parsedArea,
          fullAddress: address,
          ward,
          district,
          province,
          frontageM: frontageM ? Number(frontageM.replace(",", ".")) : null,
          depthM: depthM ? Number(depthM.replace(",", ".")) : null,
          floors: floorsM ? Number(floorsM) : null,
          bedrooms: bedroomsM ? Number(bedroomsM) : null,
          bathrooms: bathroomsM ? Number(bathroomsM) : null,
          legalStatus: legalM,
          commissionRaw: commissionM,
          contactName: sellerName,
          contactPhone: sellerPhone,
          scrapedAt: new Date().toISOString().slice(0, 19).replace("T", " "),
          notes: [
            legalM ? `Pháp lý (nguồn): ${legalM}` : null,
            frontageM ? `Mặt tiền: ${frontageM}m` : null,
            floorsM ? `Số tầng: ${floorsM}` : null,
            priceText ? `Giá gốc: ${priceText}` : null,
            areaText ? `DT gốc: ${areaText}` : null,
          ]
            .filter(Boolean)
            .join(" | "),
          imageUrls: collectCardImages(card),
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
        if (!sourceUrl) continue;
        const idMatch = sourceUrl.match(/\/(\d+)\.htm/i);
        const dedupeKey = idMatch?.[1] ? `nhatot:${idMatch[1]}` : sourceUrl.split("?")[0];
        if (seenKeys.has(dedupeKey)) continue;
        const title =
          linkEl.querySelector("h3, [class*='AdTitle']")?.textContent?.trim() ??
          linkEl.getAttribute("title")?.trim() ??
          "";
        if (!title || title.length < 8) continue;
        seenKeys.add(dedupeKey);

        const cardText = linkEl.textContent ?? "";
        const priceText =
          linkEl.querySelector("[class*='AdPrice'], [class*='price']")?.textContent?.trim() ??
          cardText.match(/\d+(?:[.,]\d+)?\s*(?:tỷ|triệu(?:\/tháng)?)/i)?.[0] ??
          null;
        const areaText = cardText.match(/\d+(?:[.,]\d+)?\s*(?:m²|m2)/i)?.[0] ?? null;
        const address =
          linkEl.querySelector("[class*='AdLocation'], [class*='location']")?.textContent?.trim() ?? null;
        const { ward, district, province } = splitAddress(address, url);
        const imgEl = linkEl.querySelector("img");
        const imgUrl = normalizeHref(imgEl?.getAttribute("data-src") || imgEl?.getAttribute("src"));
        const pLower = url.toLowerCase();
        const transactionType = pLower.includes("thue-") ? "RENT" : "SALE";
        const propertyTypeCode = pLower.includes("can-ho") || pLower.includes("chung-cu")
          ? "APARTMENT"
          : pLower.includes("dat")
            ? "LAND"
            : "TOWNHOUSE";

        items.push({
          sourceListingId: idMatch?.[1] ?? null,
          sourceUrl: sourceUrl.split("?")[0],
          sourceWebsite: host,
          adapterName: "Nhà Tốt (L2)",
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
          imageUrls: collectCardImages(linkEl),
          rawExtracted: { priceText, areaText },
        });
      } catch {
        failedCards += 1;
      }
    }
    return { supported: true, adapterName: "Nhà Tốt (L2)", items, failedCards, limit };
  }

  // Alonhadat.com.vn listing cards
  if (host === "alonhadat.com.vn" || host.endsWith(".alonhadat.com.vn")) {
    const cards = Array.from(document.querySelectorAll(".content-item, article"));
    for (const card of cards) {
      if (items.length >= limit) break;
      try {
        const linkEl = card.querySelector(".ct_title a, a[href$='.html']");
        const sourceUrl = normalizeHref(linkEl?.getAttribute("href"));
        if (!sourceUrl) continue;
        const idMatch = sourceUrl.match(/-(\d+)\.html$/i);
        const dedupeKey = idMatch?.[1] ? `alonhadat:${idMatch[1]}` : sourceUrl.split("?")[0];
        if (seenKeys.has(dedupeKey)) continue;
        const title = linkEl?.textContent?.trim() ?? "";
        if (!title || title.length < 6) continue;
        seenKeys.add(dedupeKey);

        const cardText = card.textContent ?? "";
        const priceText = card.querySelector(".ct_price")?.textContent?.trim() ?? cardText.match(/\d+(?:[.,]\d+)?\s*(?:tỷ|triệu)/i)?.[0] ?? null;
        const areaText = card.querySelector(".ct_dt")?.textContent?.trim() ?? cardText.match(/\d+(?:[.,]\d+)?\s*m[²2]/i)?.[0] ?? null;
        const address = card.querySelector(".ct_dis")?.textContent?.trim() ?? null;
        const { ward, district, province } = splitAddress(address, url);
        const imgEl = card.querySelector("img");
        const imgUrl = normalizeHref(imgEl?.getAttribute("data-src") || imgEl?.getAttribute("src"));

        items.push({
          sourceListingId: idMatch?.[1] ?? null,
          sourceUrl: sourceUrl.split("?")[0],
          sourceWebsite: "alonhadat.com.vn",
          adapterName: "Alonhadat.com.vn (L2)",
          title,
          transactionType: url.includes("cho-thue") ? "RENT" : "SALE",
          propertyTypeCode: /căn hộ|chung cư/i.test(title) ? "APARTMENT" : /biệt thự/i.test(title) ? "VILLA" : /đất/i.test(title) ? "LAND" : "TOWNHOUSE",
          priceVnd: parsePriceVnd(priceText),
          areaSqm: parseAreaSqm(areaText),
          fullAddress: address,
          ward,
          district,
          province,
          notes: [priceText ? `Giá gốc: ${priceText}` : null, areaText ? `DT gốc: ${areaText}` : null].filter(Boolean).join(" | "),
          imageUrls: collectCardImages(card),
          rawExtracted: { priceText, areaText },
        });
      } catch {
        failedCards += 1;
      }
    }
    return { supported: true, adapterName: "Alonhadat.com.vn (L2)", items, failedCards, limit };
  }

  // Mogi.vn listing cards
  if (host === "mogi.vn" || host.endsWith(".mogi.vn")) {
    const cards = Array.from(document.querySelectorAll(".props li, .prop-info"));
    for (const card of cards) {
      if (items.length >= limit) break;
      try {
        const linkEl = card.querySelector("a.link-overlay, a[href*='-id']");
        const sourceUrl = normalizeHref(linkEl?.getAttribute("href"));
        if (!sourceUrl) continue;
        const idMatch = sourceUrl.match(/-id(\d+)/i);
        const dedupeKey = idMatch?.[1] ? `mogi:${idMatch[1]}` : sourceUrl.split("?")[0];
        if (seenKeys.has(dedupeKey)) continue;
        const title = card.querySelector(".prop-title, h2")?.textContent?.trim() ?? linkEl?.textContent?.trim() ?? "";
        if (!title || title.length < 6) continue;
        seenKeys.add(dedupeKey);

        const cardText = card.textContent ?? "";
        const priceText = card.querySelector(".price")?.textContent?.trim() ?? cardText.match(/\d+(?:[.,]\d+)?\s*(?:tỷ|triệu)/i)?.[0] ?? null;
        const areaText = cardText.match(/\d+(?:[.,]\d+)?\s*m[²2]/i)?.[0] ?? null;
        const address = card.querySelector(".prop-addr")?.textContent?.trim() ?? null;
        const { ward, district, province } = splitAddress(address, url);
        const imgEl = card.querySelector("img");
        const imgUrl = normalizeHref(imgEl?.getAttribute("data-src") || imgEl?.getAttribute("src"));

        items.push({
          sourceListingId: idMatch?.[1] ?? null,
          sourceUrl: sourceUrl.split("?")[0],
          sourceWebsite: "mogi.vn",
          adapterName: "Mogi.vn (L2)",
          title,
          transactionType: url.includes("thue-") ? "RENT" : "SALE",
          propertyTypeCode: /căn hộ|chung cư/i.test(title) ? "APARTMENT" : /biệt thự/i.test(title) ? "VILLA" : /đất/i.test(title) ? "LAND" : "TOWNHOUSE",
          priceVnd: parsePriceVnd(priceText),
          areaSqm: parseAreaSqm(areaText),
          fullAddress: address,
          ward,
          district,
          province,
          notes: [priceText ? `Giá gốc: ${priceText}` : null, areaText ? `DT gốc: ${areaText}` : null].filter(Boolean).join(" | "),
          imageUrls: collectCardImages(card),
          rawExtracted: { priceText, areaText },
        });
      } catch {
        failedCards += 1;
      }
    }
    return { supported: true, adapterName: "Mogi.vn (L2)", items, failedCards, limit };
  }

  // Homedy.com & Muaban.net listing cards
  if (
    host === "homedy.com" || host.endsWith(".homedy.com") ||
    host === "muaban.net" || host.endsWith(".muaban.net")
  ) {
    const isHomedy = host.includes("homedy.com");
    const cards = Array.from(
      document.querySelectorAll(isHomedy ? ".product-item, .item" : "a[href*='-id'], [class*='list-item']"),
    );
    for (const card of cards) {
      if (items.length >= limit) break;
      try {
        const linkEl = card.tagName === "A" ? card : card.querySelector("a.title, a[href*='-es'], a[href*='-id']");
        const sourceUrl = normalizeHref(linkEl?.getAttribute("href"));
        if (!sourceUrl) continue;
        const idMatch = sourceUrl.match(/(?:-es|-id)(\d+)/i);
        const dedupeKey = idMatch?.[1] ? `${host}:${idMatch[1]}` : sourceUrl.split("?")[0];
        if (seenKeys.has(dedupeKey)) continue;
        const title = card.querySelector("h2, h3, .title, [class*='title']")?.textContent?.trim() ?? linkEl?.getAttribute("title")?.trim() ?? "";
        if (!title || title.length < 6) continue;
        seenKeys.add(dedupeKey);

        const cardText = card.textContent ?? "";
        const priceText = card.querySelector(".price, [class*='price']")?.textContent?.trim() ?? cardText.match(/\d+(?:[.,]\d+)?\s*(?:tỷ|triệu)/i)?.[0] ?? null;
        const areaText = card.querySelector(".acreage, [class*='area']")?.textContent?.trim() ?? cardText.match(/\d+(?:[.,]\d+)?\s*m[²2]/i)?.[0] ?? null;
        const address = card.querySelector(".address, [class*='address'], [class*='location']")?.textContent?.trim() ?? null;
        const { ward, district, province } = splitAddress(address, url);
        const imgEl = card.querySelector("img");
        const imgUrl = normalizeHref(imgEl?.getAttribute("data-src") || imgEl?.getAttribute("src"));

        items.push({
          sourceListingId: idMatch?.[1] ?? null,
          sourceUrl: sourceUrl.split("?")[0],
          sourceWebsite: isHomedy ? "homedy.com" : "muaban.net",
          adapterName: isHomedy ? "Homedy.com (L2)" : "Muaban.net (L2)",
          title,
          transactionType: url.includes("cho-thue") ? "RENT" : "SALE",
          propertyTypeCode: /căn hộ|chung cư/i.test(title) ? "APARTMENT" : /biệt thự/i.test(title) ? "VILLA" : /đất/i.test(title) ? "LAND" : "TOWNHOUSE",
          priceVnd: parsePriceVnd(priceText),
          areaSqm: parseAreaSqm(areaText),
          fullAddress: address,
          ward,
          district,
          province,
          notes: [priceText ? `Giá gốc: ${priceText}` : null, areaText ? `DT gốc: ${areaText}` : null].filter(Boolean).join(" | "),
          imageUrls: collectCardImages(card),
          rawExtracted: { priceText, areaText },
        });
      } catch {
        failedCards += 1;
      }
    }
    return { supported: true, adapterName: isHomedy ? "Homedy.com (L2)" : "Muaban.net (L2)", items, failedCards, limit };
  }

  // UNIVERSAL AUTO-PARSER (L2/L3): Repeating DOM Card Pattern Detector with Strict Real-Estate Filtering
  const PRICE_RE = /\b\d+(?:[.,]\d+)?\s*(?:tỷ|tỉ|triệu\/tháng|triệu\/m[²2]|tr\/tháng|tr\/m[²2]|triệu\b)(?!\s*(?:cổ phiếu|đồng\/lượng|lượng|USD|người|khách|lượt))|giá\s*thỏa\s*thuận/i;
  const AREA_RE = /\b\d+(?:[.,]\d+)?\s*(?:m²|m2|mét vuông)\b/i;
  const ADDR_RE = /(?:Phường|P\.|Xã|Quận|Q\.|Huyện|TP\.|Thành phố|Hồ Chí Minh|Hà Nội|Đà Nẵng|Bình Dương|Đồng Nai)/i;
  const LISTING_URL_RE = /\/(ban-|cho-thue-|mua-ban-|nha-dat-|can-ho-|nha-pho-|dat-nen-|biet-thu-|nha-rieng-)/i;
  const NON_LISTING_URL_RE = /\/(tin-tuc|news|bai-viet|blog|wiki|phan-tich|xu-huong|kien-thuc|su-kien|video|e-magazine|chu-de|tac-gia|tag|du-an-noi-bat)\//i;
  const NON_LISTING_TITLE_RE = /cổ phiếu|giá vàng|chứng khoán|lấy ý kiến|quy hoạch|dự báo|chính sách|đấu giá|tọa đàm|hội thảo|định hướng|giao hơn \d|metro|sjc|usd|chuyển động mới|thay đổi ra sao|\?$/i;

  const scoreRealEstateCard = (txt, href) => {
    let score = 0;
    if (PRICE_RE.test(txt)) score += 1;
    if (AREA_RE.test(txt)) score += 1;
    if (ADDR_RE.test(txt)) score += 1;
    if (LISTING_URL_RE.test(href)) score += 1;
    return score;
  };

  const findCardContainer = (anchor, href) => {
    let cur = anchor.parentElement;
    for (let depth = 0; depth < 5 && cur && cur !== document.body; depth++) {
      const txt = cur.textContent ?? "";
      if (txt.length >= 25 && txt.length <= 1200 && scoreRealEstateCard(txt, href) >= 2) {
        return cur;
      }
      cur = cur.parentElement;
    }
    return null;
  };

  const clusterMap = new Map();
  const seenNodes = new Set();
  const anchors = Array.from(document.querySelectorAll("a[href]"));
  for (const a of anchors) {
    const href = normalizeHref(a.getAttribute("href"));
    if (!href || NON_LISTING_URL_RE.test(href)) continue;
    try {
      const u = new URL(href);
      if (u.hostname !== window.location.hostname) continue;
      if (u.pathname === "/" || u.pathname.length < 6) continue;
    } catch {
      continue;
    }
    const card = findCardContainer(a, href);
    if (!card || seenNodes.has(card)) continue;
    seenNodes.add(card);
    const parent = card.parentElement;
    const cls = Array.from(card.classList).slice(0, 2).sort().join(".");
    const sig = `${parent ? parent.tagName : "ROOT"}>${card.tagName}.${cls}`;
    if (!clusterMap.has(sig)) clusterMap.set(sig, []);
    clusterMap.get(sig).push(card);
  }

  // Pick the largest repeating cluster of real-estate listing cards (count >= 2)
  let bestCards = [];
  for (const group of clusterMap.values()) {
    if (group.length >= 2 && group.length > bestCards.length) bestCards = group;
  }

  for (const card of bestCards) {
    if (items.length >= limit) break;
    try {
      const linkEl =
        card.querySelector("h2 a[href], h3 a[href], h4 a[href], a[title][href]") ??
        Array.from(card.querySelectorAll("a[href]")).find((a) => (a.textContent?.trim().length ?? 0) >= 12);
      const sourceUrl = normalizeHref(linkEl?.getAttribute("href"));
      if (!sourceUrl || NON_LISTING_URL_RE.test(sourceUrl)) continue;
      const cleanUrl = sourceUrl.split("?")[0];
      if (seenKeys.has(cleanUrl)) continue;
      const title =
        card.querySelector("h2, h3, h4")?.textContent?.trim() ||
        linkEl?.getAttribute("title")?.trim() ||
        linkEl?.textContent?.trim() ||
        "";
      if (!title || title.length < 8 || NON_LISTING_TITLE_RE.test(title)) continue;

      const cardText = card.textContent ?? "";
      if (scoreRealEstateCard(cardText, cleanUrl) < 2) continue;
      seenKeys.add(cleanUrl);
      const priceText = cardText.match(PRICE_RE)?.[0] ?? null;
      const areaText = cardText.match(AREA_RE)?.[0] ?? null;
      const address =
        Array.from(card.querySelectorAll("span, div, p"))
          .map((el) => (el.children.length <= 1 ? (el.textContent?.trim() ?? "") : ""))
          .find((t) => t.length >= 6 && t.length <= 120 && ADDR_RE.test(t) && t !== title) ??
        null;
      const { ward, district, province } = splitAddress(address, url);
      const imgEl = card.querySelector("img");
      const imgUrl = normalizeHref(imgEl?.getAttribute("data-src") || imgEl?.getAttribute("src"));
      const idMatch = cleanUrl.match(/(\d{5,12})(?:\.html?|\.htm|\/|$)/i);
      const combined = `${cleanUrl} ${title}`.toLowerCase();

      items.push({
        sourceListingId: idMatch?.[1] ?? null,
        sourceUrl: cleanUrl,
        sourceWebsite: host,
        adapterName: `Universal Auto-Parser (${host})`,
        title,
        transactionType: /cho[- ]?thuê|thuê[- ]/i.test(combined) ? "RENT" : "SALE",
        propertyTypeCode: /căn hộ|chung cư/i.test(combined)
          ? "APARTMENT"
          : /biệt thự/i.test(combined)
            ? "VILLA"
            : /shophouse/i.test(combined)
              ? "SHOPHOUSE"
              : /đất/i.test(combined)
                ? "LAND"
                : "TOWNHOUSE",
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

  if (items.length === 0) {
    return {
      supported: false,
      error: `Trang "${host}" hiện tại là trang tin tức/trang chủ, không chứa danh sách tin rao BĐS. Hãy bấm vào mục "Nhà Đất / Mua Bán" trên web rồi bấm Quét lại!`,
    };
  }

  return {
    supported: true,
    adapterName: `Universal Auto-Parser (${host})`,
    items,
    failedCards,
    limit,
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

  // Batdongsan.com.vn & Homedy.com pattern: /path/p2
  if (
    host === "batdongsan.com.vn" || host.endsWith(".batdongsan.com.vn") ||
    host === "homedy.com" || host.endsWith(".homedy.com")
  ) {
    const m = cur.pathname.match(/^(.*?)(?:\/p(\d+))?\/?$/);
    if (m) {
      const base = m[1] || cur.pathname;
      const nextPage = (m[2] ? Number(m[2]) : 1) + 1;
      cur.pathname = `${base}/p${nextPage}`;
      return cur.href;
    }
  }

  // Alonhadat.com.vn pattern: /trang--2.html
  if (host === "alonhadat.com.vn" || host.endsWith(".alonhadat.com.vn")) {
    const m = cur.pathname.match(/^(.*?)(?:\/trang--(\d+))?\.html$/i);
    if (m) {
      const nextPage = (m[2] ? Number(m[2]) : 1) + 1;
      cur.pathname = `${m[1]}/trang--${nextPage}.html`;
      return cur.href;
    }
  }

  // Mogi.vn pattern: ?cp=N
  if (host === "mogi.vn" || host.endsWith(".mogi.vn")) {
    const curPage = Number(cur.searchParams.get("cp") || "1");
    cur.searchParams.set("cp", String(curPage + 1));
    return cur.href;
  }

  // NhaTot / Muaban / generic ?page=N pattern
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
  const bdsCards = document.querySelectorAll(".js__card.re__card-full, .js__card[prid]").length;
  const cardsOnPage =
    bdsCards ||
    document.querySelectorAll(".content-item, .props li, .product-item, a[href*='.htm'] h3").length;

  return {
    currentPage,
    detectedTotalPages: maxPage,
    cardsOnPage,
  };
};

/**
 * Auto-discover the real-estate listing section URL when user starts scanning from a homepage/news portal
 * (e.g., cafeland.vn -> nhadat.cafeland.vn/nha-dat-ban/, batdongsan.com.vn -> /nha-dat-ban).
 */
window.__REM_FIND_LISTING_HUB_URL__ = function findListingHubUrl() {
  const cur = new URL(window.location.href);
  const anchors = Array.from(document.querySelectorAll("header a[href], nav a[href], a[href]"));
  const scored = [];
  for (const a of anchors) {
    const rawHref = a.getAttribute("href");
    if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("javascript:")) continue;
    let u;
    try {
      u = new URL(rawHref, cur);
    } catch {
      continue;
    }
    if (u.protocol !== "https:" || u.href === cur.href) continue;
    // Must stay on same root domain (e.g., cafeland.vn -> nhadat.cafeland.vn)
    const rootDomain = cur.hostname.split(".").slice(-2).join(".");
    if (!u.hostname.endsWith(rootDomain)) continue;

    const text = (a.textContent ?? "").trim().toLowerCase();
    const full = `${u.hostname}${u.pathname}`.toLowerCase();
    let score = 0;
    if (/^(nhà đất bán|bán nhà đất|mua bán nhà đất|mua bán bđs)$/.test(text)) score += 10;
    else if (/^(nhà đất|mua bán|bất động sản|tin rao)$/.test(text)) score += 7;
    if (/\/(nha-dat-ban|mua-ban-nha-dat|ban-nha-dat)/.test(full)) score += 8;
    if (u.hostname.startsWith("nhadat.")) score += 6;
    if (score > 0) scored.push({ url: u.href, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.url ?? null;
};
