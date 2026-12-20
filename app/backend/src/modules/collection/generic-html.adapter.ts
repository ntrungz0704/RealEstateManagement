import type {
  FieldProvenance,
  RawExtractedListing,
  SiteAdapter,
} from "./adapter.interface.js";

function notFound<T = string>(): FieldProvenance<T> {
  return { value: null, method: "not-found" };
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  );
}

function extractMetaContent(html: string, attrName: string, attrValue: string): string | null {
  const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(
      `<meta[^>]+${attrName}=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
      "i",
    ),
    new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+${attrName}=["']${escaped}["']`,
      "i",
    ),
  ];
  for (const re of patterns) {
    const match = html.match(re);
    if (match?.[1]) {
      const cleaned = decodeHtmlEntities(match[1]);
      if (cleaned) return cleaned;
    }
  }
  return null;
}

function extractTagText(html: string, tag: string): string | null {
  const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i");
  const match = html.match(re);
  if (!match?.[1]) return null;
  const cleaned = stripTags(match[1]);
  return cleaned || null;
}

function parseJsonLdBlocks(html: string): Array<Record<string, unknown>> {
  const blocks: Array<Record<string, unknown>> = [];
  const re =
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) !== null) {
    const raw = match[1]?.trim();
    if (!raw) continue;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === "object") {
            blocks.push(item as Record<string, unknown>);
          }
        }
      } else if (parsed && typeof parsed === "object") {
        const obj = parsed as Record<string, unknown>;
        if (Array.isArray(obj["@graph"])) {
          for (const g of obj["@graph"]) {
            if (g && typeof g === "object") {
              blocks.push(g as Record<string, unknown>);
            }
          }
        } else {
          blocks.push(obj);
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks safely
    }
  }
  return blocks;
}

function strOrNull(val: unknown): string | null {
  if (typeof val === "string" && val.trim().length > 0) return val.trim();
  if (typeof val === "number" && Number.isFinite(val)) return String(val);
  return null;
}

export class GenericHtmlAdapter implements SiteAdapter {
  readonly id = "generic-html";
  readonly name = "Generic HTML Adapter";

  canHandle(_url: URL): boolean {
    return true;
  }

  extract(html: string, url: URL): RawExtractedListing {
    const jsonLdBlocks = parseJsonLdBlocks(html);
    const plainText = stripTags(html);

    let title: FieldProvenance<string> = notFound();
    let description: FieldProvenance<string> = notFound();
    let priceRaw: FieldProvenance<string> = notFound();
    let areaRaw: FieldProvenance<string> = notFound();
    let transactionTypeRaw: FieldProvenance<string> = notFound();
    let propertyTypeRaw: FieldProvenance<string> = notFound();
    let addressRaw: FieldProvenance<string> = notFound();
    let provinceRaw: FieldProvenance<string> = notFound();
    let districtRaw: FieldProvenance<string> = notFound();
    const wardRaw: FieldProvenance<string> = notFound();
    let streetRaw: FieldProvenance<string> = notFound();
    const contactNameRaw: FieldProvenance<string> = notFound();
    let contactPhoneRaw: FieldProvenance<string> = notFound();
    let sourceListingId: FieldProvenance<string> = notFound();
    const imageUrlSet = new Set<string>();

    // 1. JSON-LD extraction
    for (const obj of jsonLdBlocks) {
      if (!title.value) {
        const name = strOrNull(obj.name) ?? strOrNull(obj.headline);
        if (name) title = { value: name, method: "json-ld", sourceLocation: "name" };
      }
      if (!description.value) {
        const desc = strOrNull(obj.description);
        if (desc) {
          description = {
            value: desc,
            method: "json-ld",
            sourceLocation: "description",
          };
        }
      }
      if (!sourceListingId.value) {
        const sku = strOrNull(obj.sku) ?? strOrNull(obj.identifier);
        if (sku) {
          sourceListingId = {
            value: sku,
            method: "json-ld",
            sourceLocation: "sku/identifier",
          };
        }
      }
      if (!priceRaw.value && obj.offers && typeof obj.offers === "object") {
        const offers = Array.isArray(obj.offers)
          ? (obj.offers[0] as Record<string, unknown> | undefined)
          : (obj.offers as Record<string, unknown>);
        const p = strOrNull(offers?.price);
        const cur = strOrNull(offers?.priceCurrency);
        if (p) {
          priceRaw = {
            value: cur ? `${p} ${cur}` : p,
            method: "json-ld",
            sourceLocation: "offers.price",
          };
        }
      }
      if (!areaRaw.value && obj.floorSize && typeof obj.floorSize === "object") {
        const fs = obj.floorSize as Record<string, unknown>;
        const v = strOrNull(fs.value);
        if (v) {
          areaRaw = {
            value: `${v} m²`,
            method: "json-ld",
            sourceLocation: "floorSize.value",
          };
        }
      }
      if (obj.address && typeof obj.address === "object") {
        const addr = obj.address as Record<string, unknown>;
        const street = strOrNull(addr.streetAddress);
        const locality = strOrNull(addr.addressLocality);
        const region = strOrNull(addr.addressRegion);
        if (street && !streetRaw.value) {
          streetRaw = {
            value: street,
            method: "json-ld",
            sourceLocation: "address.streetAddress",
          };
        }
        if (locality && !districtRaw.value) {
          districtRaw = {
            value: locality,
            method: "json-ld",
            sourceLocation: "address.addressLocality",
          };
        }
        if (region && !provinceRaw.value) {
          provinceRaw = {
            value: region,
            method: "json-ld",
            sourceLocation: "address.addressRegion",
          };
        }
        const combined = [street, locality, region].filter(Boolean).join(", ");
        if (combined && !addressRaw.value) {
          addressRaw = {
            value: combined,
            method: "json-ld",
            sourceLocation: "address",
          };
        }
      }
      if (typeof obj.image === "string" && /^https?:\/\//i.test(obj.image)) {
        imageUrlSet.add(obj.image);
      } else if (Array.isArray(obj.image)) {
        for (const img of obj.image) {
          if (typeof img === "string" && /^https?:\/\//i.test(img)) {
            imageUrlSet.add(img);
          }
        }
      }
    }

    // 2. Open Graph & Meta tags
    if (!title.value) {
      const ogTitle = extractMetaContent(html, "property", "og:title");
      if (ogTitle) {
        title = { value: ogTitle, method: "open-graph", sourceLocation: "og:title" };
      }
    }
    if (!description.value) {
      const ogDesc =
        extractMetaContent(html, "property", "og:description") ??
        extractMetaContent(html, "name", "description");
      if (ogDesc) {
        description = {
          value: ogDesc,
          method: "open-graph",
          sourceLocation: "og:description",
        };
      }
    }
    const ogImage = extractMetaContent(html, "property", "og:image");
    if (ogImage && /^https?:\/\//i.test(ogImage)) {
      imageUrlSet.add(ogImage);
    }
    if (!priceRaw.value) {
      const ogPrice = extractMetaContent(html, "property", "product:price:amount");
      if (ogPrice) {
        priceRaw = {
          value: ogPrice,
          method: "open-graph",
          sourceLocation: "product:price:amount",
        };
      }
    }

    // 3. Semantic HTML fallbacks
    if (!title.value) {
      const h1 = extractTagText(html, "h1");
      if (h1) {
        title = { value: h1, method: "semantic-html", sourceLocation: "h1" };
      } else {
        const docTitle = extractTagText(html, "title");
        if (docTitle) {
          title = {
            value: docTitle,
            method: "semantic-html",
            sourceLocation: "title",
          };
        }
      }
    }

    // 4. Controlled Vietnamese text patterns (only when explicit units exist)
    const combinedText = `${title.value ?? ""} ${description.value ?? ""} ${plainText.slice(0, 4000)}`;

    if (!priceRaw.value) {
      const priceMatch = combinedText.match(
        /(\d+(?:[.,]\d+)?)\s*(tỷ|ty|triệu|trieu)(?:\s*\/\s*tháng)?/i,
      );
      if (priceMatch?.[0]) {
        priceRaw = {
          value: priceMatch[0].trim(),
          method: "text-pattern",
          sourceLocation: "body-text",
        };
      }
    }

    if (!areaRaw.value) {
      const areaMatch = combinedText.match(/(\d+(?:[.,]\d+)?)\s*(?:m²|m2)\b/i);
      if (areaMatch?.[0]) {
        areaRaw = {
          value: areaMatch[0].trim(),
          method: "text-pattern",
          sourceLocation: "body-text",
        };
      }
    }

    if (!transactionTypeRaw.value) {
      if (/\b(cho thuê|cần thuê|thuê nhà|thuê căn hộ)\b/i.test(combinedText)) {
        transactionTypeRaw = {
          value: "RENT",
          method: "text-pattern",
          sourceLocation: "title/body",
        };
      } else if (/\b(bán|chào bán|nhượng|sang nhượng)\b/i.test(combinedText)) {
        transactionTypeRaw = {
          value: "SALE",
          method: "text-pattern",
          sourceLocation: "title/body",
        };
      }
    }

    if (!propertyTypeRaw.value) {
      const typeRules: Array<[RegExp, string]> = [
        [/\b(chung cư|căn hộ)\b/i, "APARTMENT"],
        [/\b(biệt thự|villa)\b/i, "VILLA"],
        [/\b(nhà mặt phố|mặt tiền|shophouse)\b/i, "SHOPHOUSE"],
        [/\b(đất nền|đất thổ cư|bán đất)\b/i, "LAND"],
        [/\b(nhà phố|nhà riêng|nhà hẻm)\b/i, "TOWNHOUSE"],
      ];
      for (const [re, code] of typeRules) {
        if (re.test(combinedText)) {
          propertyTypeRaw = {
            value: code,
            method: "text-pattern",
            sourceLocation: "title/body",
          };
          break;
        }
      }
    }

    if (!contactPhoneRaw.value) {
      const phoneMatch = combinedText.match(/\b(0[35789]\d{8})\b/);
      if (phoneMatch?.[1]) {
        contactPhoneRaw = {
          value: phoneMatch[1],
          method: "text-pattern",
          sourceLocation: "body-text",
        };
      }
    }

    return {
      adapterId: this.id,
      adapterName: this.name,
      sourceUrl: url.toString(),
      title,
      description,
      priceRaw,
      areaRaw,
      transactionTypeRaw,
      propertyTypeRaw,
      addressRaw,
      provinceRaw,
      districtRaw,
      wardRaw,
      streetRaw,
      contactNameRaw,
      contactPhoneRaw,
      sourceListingId,
      imageUrls: Array.from(imageUrlSet).slice(0, 10),
    };
  }
}
