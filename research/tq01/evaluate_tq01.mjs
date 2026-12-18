/**
 * TQ-01 Synthetic Duplicate Matching Evaluation Script (117 pairs + malformed robustness)
 * Deterministic, local-only, zero external dependencies, synthetic data only.
 */

const BASE_PROP = {
  transactionType: "SALE",
  propertyTypeCode: "TOWNHOUSE",
  province: "TP.HCM",
  district: "Quận 7",
  ward: "Tân Phong",
  addressLine: "123 Nguyễn Thị Thập",
  areaSqm: 100,
  areaMeasurementType: "FLOOR",
  priceVnd: 12_500_000_000,
  externalUrl: null,
};

function makePair(id, category, expected, expectedTier, rationale, aOverrides, bOverrides) {
  return {
    id,
    category,
    expected,
    expectedTier,
    rationale,
    a: { ...BASE_PROP, title: "Nhà phố 123 Nguyễn Thị Thập", ...aOverrides },
    b: { ...BASE_PROP, title: "Nhà phố 123 Nguyễn Thị Thập", ...bOverrides },
  };
}

export const SYNTHETIC_PAIRS = [
  // 1-4: Clear duplicates (4)
  makePair("PAIR-01", "Clear duplicate (different sources)", "DUPLICATE", "HIGH", "Exact address, area, price, type", { externalUrl: "https://a.test/1" }, { externalUrl: "https://b.test/2" }),
  makePair("PAIR-02", "Clear duplicate (different sources)", "DUPLICATE", "HIGH", "Same villa", { propertyTypeCode: "VILLA", addressLine: "10 Hà Huy Tập", areaSqm: 250, priceVnd: 35e9 }, { propertyTypeCode: "VILLA", addressLine: "10 Hà Huy Tập", areaSqm: 250, priceVnd: 35e9 }),
  makePair("PAIR-03", "Clear duplicate (different sources)", "DUPLICATE", "HIGH", "Same apartment unit", { propertyTypeCode: "APARTMENT", addressLine: "208 Nguyễn Hữu Cảnh", district: "Bình Thạnh", title: "Căn hộ A12.05", areaSqm: 80, priceVnd: 6e9 }, { propertyTypeCode: "APARTMENT", addressLine: "208 Nguyễn Hữu Cảnh", district: "Bình Thạnh", title: "Bán căn hộ A12.05", areaSqm: 80, priceVnd: 6e9 }),
  makePair("PAIR-04", "Clear duplicate (different sources)", "DUPLICATE", "HIGH", "Same rental shophouse", { transactionType: "RENT", propertyTypeCode: "SHOPHOUSE", addressLine: "50 Nguyễn Văn Linh", areaSqm: 120, priceVnd: 45e6 }, { transactionType: "RENT", propertyTypeCode: "SHOPHOUSE", addressLine: "50 Nguyễn Văn Linh", areaSqm: 120, priceVnd: 45e6 }),

  // 5-7: Formatting & diacritics (3)
  makePair("PAIR-05", "Formatting & diacritics", "DUPLICATE", "HIGH", "Unaccented vs accented", { title: "Can ho Thao Dien Pearl", district: "Quận 2", addressLine: "12 Quoc Huong", areaSqm: 85.5, priceVnd: 6.2e9 }, { title: "Căn hộ Thảo Điền Pearl", district: "Quan 2", addressLine: "12 Quốc Hương", areaSqm: 85.5, priceVnd: 6.2e9 }),
  makePair("PAIR-06", "Formatting & diacritics", "DUPLICATE", "HIGH", "Extra spaces and casing", { addressLine: "  123   NGUYỄN THỊ THẬP " }, { addressLine: "123 nguyễn thị thập" }),
  makePair("PAIR-07", "Formatting & diacritics", "DUPLICATE", "HIGH", "NFC vs NFD Unicode", { addressLine: "123 Nguyễn Thị Thập".normalize("NFC") }, { addressLine: "123 Nguyễn Thị Thập".normalize("NFD") }),

  // 8-12: Apartment units & floors (5)
  makePair("PAIR-08", "Same building, different units (similar area)", "NOT_DUPLICATE", "LOW", "A12.05 vs B12.05", { propertyTypeCode: "APARTMENT", district: "Bình Thạnh", addressLine: "208 Nguyễn Hữu Cảnh", title: "Căn hộ A12.05", areaSqm: 80, priceVnd: 6.2e9 }, { propertyTypeCode: "APARTMENT", district: "Bình Thạnh", addressLine: "208 Nguyễn Hữu Cảnh", title: "Căn hộ B12.05", areaSqm: 80, priceVnd: 6.2e9 }),
  makePair("PAIR-09", "Same building, different units (similar area)", "NOT_DUPLICATE", "LOW", "T1-08.01 vs T2-08.01", { propertyTypeCode: "APARTMENT", district: "Quận 2", addressLine: "159 Xa Lộ Hà Nội", title: "Masteri T1-08.01", areaSqm: 72, priceVnd: 5.1e9 }, { propertyTypeCode: "APARTMENT", district: "Quận 2", addressLine: "159 Xa Lộ Hà Nội", title: "Masteri T2-08.01", areaSqm: 72, priceVnd: 5.1e9 }),
  makePair("PAIR-10", "Same building, different units", "NOT_DUPLICATE", "LOW", "P.802 vs P.2005", { propertyTypeCode: "APARTMENT", district: "Bình Thạnh", addressLine: "208 Nguyễn Hữu Cảnh", title: "Căn hộ tầng 8 P.802", areaSqm: 78, priceVnd: 6e9 }, { propertyTypeCode: "APARTMENT", district: "Bình Thạnh", addressLine: "208 Nguyễn Hữu Cảnh", title: "Căn hộ tầng 20 P.2005", areaSqm: 112, priceVnd: 9.5e9 }),
  makePair("PAIR-11", "Same building, floor-only difference (ambiguous)", "POSSIBLE_DUPLICATE", "MEDIUM", "Lầu 5 vs Lầu 18 without unit number", { propertyTypeCode: "APARTMENT", district: "Quận 7", addressLine: "101 Tôn Dật Tiên", title: "Sunrise City Lầu 5", areaSqm: 95, priceVnd: 5.5e9 }, { propertyTypeCode: "APARTMENT", district: "Quận 7", addressLine: "101 Tôn Dật Tiên", title: "Sunrise City Lầu 18", areaSqm: 95, priceVnd: 5.5e9 }),
  makePair("PAIR-12", "Same building, missing unit on one side", "DUPLICATE", "HIGH", "Exact address + area + same building", { propertyTypeCode: "APARTMENT", district: "Quận 7", addressLine: "101 Tôn Dật Tiên", title: "Sunrise City A10.02", areaSqm: 95, priceVnd: 5.5e9 }, { propertyTypeCode: "APARTMENT", district: "Quận 7", addressLine: "101 Tôn Dật Tiên", title: "Bán căn hộ Sunrise City 95m2", areaSqm: 95, priceVnd: 5.5e9 }),

  // 13-18: Address, propertyType, transactionType conflicts (6)
  makePair("PAIR-13", "Same street, different house numbers", "NOT_DUPLICATE", "LOW", "12 vs 123", { addressLine: "12 Nguyễn Thị Thập" }, { addressLine: "123 Nguyễn Thị Thập" }),
  makePair("PAIR-14", "Same street, different alley numbers", "NOT_DUPLICATE", "LOW", "220/14 vs 220/18", { addressLine: "220/14 Lý Thường Kiệt" }, { addressLine: "220/18 Lý Thường Kiệt" }),
  makePair("PAIR-15", "Same address, different property types", "NOT_DUPLICATE", "LOW", "LAND vs SHOPHOUSE", { propertyTypeCode: "RESIDENTIAL_LAND", areaSqm: 200, priceVnd: 15e9 }, { propertyTypeCode: "SHOPHOUSE", areaSqm: 60, priceVnd: 5e9 }),
  makePair("PAIR-16", "Same address, different property types", "NOT_DUPLICATE", "LOW", "OFFICE vs APARTMENT", { propertyTypeCode: "OFFICE", areaSqm: 150, priceVnd: 10e9 }, { propertyTypeCode: "APARTMENT", areaSqm: 80, priceVnd: 5e9 }),
  makePair("PAIR-17", "Same address, SALE vs RENT", "NOT_DUPLICATE", "LOW", "SALE vs RENT", { transactionType: "SALE", priceVnd: 5e9 }, { transactionType: "RENT", priceVnd: 18e6 }),
  makePair("PAIR-18", "Same address, SALE vs RENT", "NOT_DUPLICATE", "LOW", "RENT vs SALE", { transactionType: "RENT", priceVnd: 25e6 }, { transactionType: "SALE", priceVnd: 8e9 }),

  // 19-22: Changed price / changed title (4)
  makePair("PAIR-19", "Same property with changed price", "DUPLICATE", "HIGH", "Price reduced 4%", { priceVnd: 12_500_000_000 }, { priceVnd: 12_000_000_000 }),
  makePair("PAIR-20", "Same property with changed price", "DUPLICATE", "HIGH", "Price reduced 15%", { priceVnd: 10_000_000_000 }, { priceVnd: 8_500_000_000 }),
  makePair("PAIR-21", "Same property with changed title", "DUPLICATE", "HIGH", "Different marketing title", { title: "Bán gấp nhà hẻm xe hơi" }, { title: "Chính chủ cần bán nhà 123 Nguyễn Thị Thập" }),
  makePair("PAIR-22", "Same property with changed title", "DUPLICATE", "HIGH", "Short vs descriptive title", { title: "Nhà Q7" }, { title: "Bán nhà phố 4 tầng 123 Nguyễn Thị Thập Quận 7" }),

  // 23-26: Missing address / area / price (4)
  makePair("PAIR-23", "Missing address", "POSSIBLE_DUPLICATE", "MEDIUM", "District + area + price match, no street", { addressLine: null, title: "Nhà gần Lotte Q7" }, { addressLine: null, title: "Bán nhà khu Lotte Quận 7" }),
  makePair("PAIR-24", "Missing address", "NOT_DUPLICATE", "LOW", "No street, different titles & prices", { addressLine: null, title: "Nhà hẻm Tân Quy", priceVnd: 5e9 }, { addressLine: null, title: "Biệt thự Phú Mỹ Hưng", priceVnd: 25e9 }),
  makePair("PAIR-25", "Missing area and price", "POSSIBLE_DUPLICATE", "MEDIUM", "Exact street address, missing area/price", { areaSqm: null, priceVnd: null }, { areaSqm: null, priceVnd: null }),
  makePair("PAIR-26", "Missing area and price", "POSSIBLE_DUPLICATE", "MEDIUM", "Exact street address, one missing area", { areaSqm: null, priceVnd: 12e9 }, { areaSqm: 100, priceVnd: null }),

  // 27-28: Admin naming conventions (2)
  makePair("PAIR-27", "Admin naming conventions", "DUPLICATE", "HIGH", "Q.7 vs Quận 7", { district: "Q.7" }, { district: "Quận 7" }),
  makePair("PAIR-28", "Admin naming conventions", "DUPLICATE", "HIGH", "Q2 vs Quan 2", { district: "Q2" }, { district: "Quan 2" }),

  // 29-31: Historical administrative boundaries (3)
  makePair("PAIR-29", "Historical boundary change", "POSSIBLE_DUPLICATE", "MEDIUM", "Quận 2 vs TP. Thủ Đức (never HIGH)", { district: "Quận 2", addressLine: "12 Quốc Hương" }, { district: "TP. Thủ Đức", addressLine: "12 Quốc Hương" }),
  makePair("PAIR-30", "Historical boundary change", "POSSIBLE_DUPLICATE", "MEDIUM", "Quận 9 vs TP. Thủ Đức (never HIGH)", { district: "Quận 9", addressLine: "88 Lê Văn Việt" }, { district: "TP. Thủ Đức", addressLine: "88 Lê Văn Việt" }),
  makePair("PAIR-31", "Historical boundary distinct former districts", "NOT_DUPLICATE", "LOW", "Quận 2 vs Quận 9 are distinct", { district: "Quận 2", addressLine: "12 Quốc Hương" }, { district: "Quận 9", addressLine: "12 Quốc Hương" }),

  // 32-34: Area policy (3)
  makePair("PAIR-32", "Area inconsistency (minor 2%)", "DUPLICATE", "HIGH", "100 vs 102 m2", { areaSqm: 100 }, { areaSqm: 102 }),
  makePair("PAIR-33", "Area inconsistency (moderate 10%)", "POSSIBLE_DUPLICATE", "MEDIUM", "100 vs 110 m2 (neutral, not HIGH)", { areaSqm: 100 }, { areaSqm: 110 }),
  makePair("PAIR-34", "Area inconsistency (large 25%)", "POSSIBLE_DUPLICATE", "MEDIUM", "100 vs 125 m2 with exact address -> review", { areaSqm: 100 }, { areaSqm: 125 }),

  // 35-46: URL identity vs Property identity (12)
  makePair("PAIR-35", "Same URL, all identity fields missing", "NOT_DUPLICATE", "LOW", "URL alone cannot authorize HIGH or MEDIUM without identity", { externalUrl: "https://site.test/p/1", district: null, addressLine: null, areaSqm: null, priceVnd: null, title: "A" }, { externalUrl: "https://site.test/p/1", district: null, addressLine: null, areaSqm: null, priceVnd: null, title: "B" }),
  makePair("PAIR-36", "Same URL, same tx/type only", "POSSIBLE_DUPLICATE", "MEDIUM", "URL + tx/type only -> MEDIUM", { externalUrl: "https://site.test/p/2", district: null, addressLine: null, areaSqm: null, priceVnd: null, title: "Tin A" }, { externalUrl: "https://site.test/p/2", district: null, addressLine: null, areaSqm: null, priceVnd: null, title: "Tin B" }),
  makePair("PAIR-37", "Same URL, same district only", "POSSIBLE_DUPLICATE", "MEDIUM", "URL + district only -> MEDIUM", { externalUrl: "https://site.test/p/3", addressLine: null, areaSqm: null, priceVnd: null, title: "Tin A" }, { externalUrl: "https://site.test/p/3", addressLine: null, areaSqm: null, priceVnd: null, title: "Tin B" }),
  makePair("PAIR-38", "Same URL, exact address but no area", "POSSIBLE_DUPLICATE", "MEDIUM", "Missing area -> cannot HIGH", { externalUrl: "https://site.test/p/4", areaSqm: null }, { externalUrl: "https://site.test/p/4", areaSqm: null }),
  makePair("PAIR-39", "Same URL, exact address and area <=3%", "DUPLICATE", "HIGH", "Independent identity confirmed", { externalUrl: "https://site.test/p/5/?utm=1", priceVnd: 12e9 }, { externalUrl: "https://site.test/p/5", priceVnd: 11.5e9 }),
  makePair("PAIR-40", "Same URL, different house number", "NOT_DUPLICATE", "LOW", "Address contradiction overrides URL", { externalUrl: "https://site.test/p/6", addressLine: "10 Đường A" }, { externalUrl: "https://site.test/p/6", addressLine: "99 Đường A" }),
  makePair("PAIR-41", "Same URL, different apartment unit", "NOT_DUPLICATE", "LOW", "Unit contradiction overrides URL", { externalUrl: "https://site.test/p/7", propertyTypeCode: "APARTMENT", title: "Căn hộ A12.05" }, { externalUrl: "https://site.test/p/7", propertyTypeCode: "APARTMENT", title: "Căn hộ B08.02" }),
  makePair("PAIR-42", "Same URL, materially different area", "POSSIBLE_DUPLICATE", "MEDIUM", "Area >15% prevents HIGH even with same URL", { externalUrl: "https://site.test/p/8", areaSqm: 60 }, { externalUrl: "https://site.test/p/8", areaSqm: 150 }),
  makePair("PAIR-43", "Same URL, contradictory district", "NOT_DUPLICATE", "LOW", "District contradiction overrides URL", { externalUrl: "https://site.test/p/9", district: "Quận 1" }, { externalUrl: "https://site.test/p/9", district: "Quận 3" }),
  makePair("PAIR-44", "Same URL, changed price, confirmed identity", "DUPLICATE", "HIGH", "Changed price, exact address+area", { externalUrl: "https://site.test/p/10", priceVnd: 12e9 }, { externalUrl: "https://site.test/p/10", priceVnd: 11e9 }),
  makePair("PAIR-45", "Different domains, identical path", "NOT_DUPLICATE", "LOW", "Different domains must not match URL", { externalUrl: "https://a.test/p/1", addressLine: "10 Đường A", district: "Quận 1" }, { externalUrl: "https://b.test/p/1", addressLine: "20 Đường B", district: "Quận 3" }),
  makePair("PAIR-46", "Invalid URLs", "DUPLICATE", "HIGH", "Invalid URLs ignored, address+area match", { externalUrl: "not-a-url" }, { externalUrl: "also-invalid" }),

  // 47-52: Address normalization & contradictions (6)
  makePair("PAIR-47", "Address abbreviation Đ. vs Đường", "DUPLICATE", "HIGH", "Normalized Đ. === Đường", { addressLine: "123 Đ. Nguyễn Thị Thập" }, { addressLine: "123 Đường Nguyễn Thị Thập" }),
  makePair("PAIR-48", "Ward/district appended to address", "POSSIBLE_DUPLICATE", "MEDIUM", "One has ward appended -> PROBABLE", { addressLine: "123 Nguyễn Thị Thập, Tân Phong" }, { addressLine: "123 Nguyễn Thị Thập" }),
  makePair("PAIR-49", "Missing house number", "POSSIBLE_DUPLICATE", "MEDIUM", "Street only vs numbered -> INSUFFICIENT", { addressLine: "Nguyễn Thị Thập" }, { addressLine: "123 Nguyễn Thị Thập" }),
  makePair("PAIR-50", "Different verified street names", "NOT_DUPLICATE", "LOW", "Different street names", { addressLine: "10 Nguyễn Văn Linh" }, { addressLine: "10 Huỳnh Tấn Phát" }),
  makePair("PAIR-51", "Different house numbers 12 vs 123", "NOT_DUPLICATE", "LOW", "12 !== 123", { addressLine: "12 Nguyễn Thị Thập" }, { addressLine: "123 Nguyễn Thị Thập" }),
  makePair("PAIR-52", "Similar titles, different districts", "NOT_DUPLICATE", "LOW", "Different districts", { title: "Nhà phố đẹp giá tốt", district: "Quận 7", addressLine: "10 Đường A" }, { title: "Nhà phố đẹp giá tốt", district: "Bình Thạnh", addressLine: "20 Đường B" }),

  // 53-60: Missing enum/data vs hard conflict (8)
  makePair("PAIR-53", "Missing transactionType on one side", "POSSIBLE_DUPLICATE", "MEDIUM", "Missing tx is not hard conflict", { transactionType: null }, { transactionType: "SALE" }),
  makePair("PAIR-54", "Missing propertyTypeCode on both sides", "POSSIBLE_DUPLICATE", "MEDIUM", "Missing type is not hard conflict", { propertyTypeCode: null }, { propertyTypeCode: null }),
  makePair("PAIR-55", "Invalid transactionType enum", "POSSIBLE_DUPLICATE", "MEDIUM", "Invalid enum treated as unknown", { transactionType: "LEASE" }, { transactionType: "SALE" }),
  makePair("PAIR-56", "Missing district on one side", "POSSIBLE_DUPLICATE", "MEDIUM", "Missing district -> MEDIUM", { district: null }, { district: "Quận 7" }),
  makePair("PAIR-57", "Negative area treated as missing", "POSSIBLE_DUPLICATE", "MEDIUM", "Negative area -> MEDIUM", { areaSqm: -10 }, { areaSqm: 100 }),
  makePair("PAIR-58", "Zero area treated as missing", "POSSIBLE_DUPLICATE", "MEDIUM", "Zero area -> MEDIUM", { areaSqm: 0 }, { areaSqm: 100 }),
  makePair("PAIR-59", "NaN/Infinity area treated as missing", "POSSIBLE_DUPLICATE", "MEDIUM", "NaN/Infinity -> MEDIUM", { areaSqm: Number.NaN }, { areaSqm: Number.POSITIVE_INFINITY }),
  makePair("PAIR-60", "Invalid numeric string area", "POSSIBLE_DUPLICATE", "MEDIUM", "String area -> MEDIUM", { areaSqm: "abc" }, { areaSqm: 100 }),

  // 61-65: Different properties with similar prices/areas & insufficient evidence (5)
  makePair("PAIR-61", "Different properties, similar price & area", "NOT_DUPLICATE", "LOW", "Different districts", { district: "Quận 7", addressLine: "15 Đường số 3" }, { district: "Gò Vấp", addressLine: "22 Đường số 8" }),
  makePair("PAIR-62", "Different properties, similar price & area", "NOT_DUPLICATE", "LOW", "Same district, different streets", { addressLine: "10 Nguyễn Văn Linh" }, { addressLine: "99 Huỳnh Tấn Phát" }),
  makePair("PAIR-63", "Insufficient evidence", "NOT_DUPLICATE", "LOW", "Only district matches", { addressLine: null, areaSqm: null, priceVnd: null, title: "BĐS A" }, { addressLine: null, areaSqm: null, priceVnd: null, title: "BĐS B" }),
  makePair("PAIR-64", "Insufficient evidence (empty title & address)", "NOT_DUPLICATE", "LOW", "Empty title and address", { addressLine: "", title: "", areaSqm: null, priceVnd: null }, { addressLine: "", title: "", areaSqm: null, priceVnd: null }),
  makePair("PAIR-65", "Conflicting propertyTypeCode", "NOT_DUPLICATE", "LOW", "TOWNHOUSE vs VILLA", { propertyTypeCode: "TOWNHOUSE" }, { propertyTypeCode: "VILLA" }),

  // 66-76: Malformed inputs & robustness (11)
  { id: "PAIR-66", category: "Malformed records", expected: "NOT_DUPLICATE", expectedTier: "LOW", rationale: "Null record A", a: null, b: {} },
  { id: "PAIR-67", category: "Malformed records", expected: "NOT_DUPLICATE", expectedTier: "LOW", rationale: "Undefined record B", a: {}, b: undefined },
  { id: "PAIR-68", category: "Malformed records", expected: "NOT_DUPLICATE", expectedTier: "LOW", rationale: "Empty objects", a: {}, b: {} },
  { id: "PAIR-69", category: "Malformed records", expected: "NOT_DUPLICATE", expectedTier: "LOW", rationale: "Array instead of object", a: [], b: {} },
  { id: "PAIR-70", category: "Malformed records", expected: "NOT_DUPLICATE", expectedTier: "LOW", rationale: "Primitive string", a: "bad", b: 123 },
  { id: "PAIR-71", category: "Malformed records", expected: "NOT_DUPLICATE", expectedTier: "LOW", rationale: "Nested object in addressLine", a: { addressLine: { bad: true } }, b: { addressLine: "123 A" } },
  makePair("PAIR-72", "Same property, different domains", "DUPLICATE", "HIGH", "Different domains, same property", { externalUrl: "https://site1.test/1" }, { externalUrl: "https://site2.test/99" }),
  makePair("PAIR-73", "Same property, price increased 20%", "DUPLICATE", "HIGH", "Price changed >10% but exact address+area", { priceVnd: 10e9 }, { priceVnd: 12e9 }),
  makePair("PAIR-74", "Same property, missing price on both", "DUPLICATE", "HIGH", "Exact address+area+district", { priceVnd: null }, { priceVnd: null }),
  makePair("PAIR-75", "Same property, missing title on one", "DUPLICATE", "HIGH", "Exact address+area+district", { title: "" }, { title: "Nhà phố 123 Nguyễn Thị Thập" }),
  makePair("PAIR-76", "Conflicting district", "NOT_DUPLICATE", "LOW", "Quận 1 vs Quận 3", { district: "Quận 1" }, { district: "Quận 3" }),

  // 77-92: R2 (PropertyTypeCode), R3 (Full Address Semantics), R4 (Area Semantics) (16 new edge cases)
  makePair("PAIR-77", "R2: Both invalid propertyTypeCode", "POSSIBLE_DUPLICATE", "MEDIUM", "Same invalid code cannot authorize HIGH", { propertyTypeCode: "INVALID_TYPE" }, { propertyTypeCode: "INVALID_TYPE" }),
  makePair("PAIR-78", "R2: One valid, one invalid propertyTypeCode", "POSSIBLE_DUPLICATE", "MEDIUM", "Invalid code treated as unknown", { propertyTypeCode: "TOWNHOUSE" }, { propertyTypeCode: "BAD_CODE" }),
  makePair("PAIR-79", "R2: One valid, one missing propertyTypeCode", "POSSIBLE_DUPLICATE", "MEDIUM", "Missing code cannot authorize HIGH", { propertyTypeCode: "TOWNHOUSE" }, { propertyTypeCode: null }),
  makePair("PAIR-80", "R2: Two different valid propertyTypeCodes", "NOT_DUPLICATE", "LOW", "TOWNHOUSE vs APARTMENT", { propertyTypeCode: "TOWNHOUSE" }, { propertyTypeCode: "APARTMENT" }),
  makePair("PAIR-81", "R2: Whitespace/lowercase valid propertyTypeCode", "DUPLICATE", "HIGH", "Normalized ' townhouse '", { propertyTypeCode: " townhouse " }, { propertyTypeCode: "TOWNHOUSE" }),

  makePair("PAIR-82", "R3: Same house & street, different wards", "NOT_DUPLICATE", "LOW", "Tân Phong vs Tân Quy -> CONFLICT", { addressLine: "123 Nguyễn Thị Thập, Tân Phong" }, { addressLine: "123 Nguyễn Thị Thập, Tân Quy" }),
  makePair("PAIR-83", "R3: One has ward suffix, one has none", "POSSIBLE_DUPLICATE", "MEDIUM", "PARTIAL address -> cannot HIGH", { addressLine: "123 Nguyễn Thị Thập, Tân Phong" }, { addressLine: "123 Nguyễn Thị Thập" }),
  makePair("PAIR-84", "R3: Both have same unrecognized suffix (no P. prefix)", "POSSIBLE_DUPLICATE", "MEDIUM", "Unrecognized suffix without P. prefix cannot qualify for HIGH", { addressLine: "123 Nguyễn Thị Thập, Tân Phong" }, { addressLine: "123 Nguyễn Thị Thập, Tân Phong" }),
  makePair("PAIR-85", "R3: Street only (missing house number)", "POSSIBLE_DUPLICATE", "MEDIUM", "PARTIAL address -> cannot HIGH", { addressLine: "Nguyễn Thị Thập" }, { addressLine: "Nguyễn Thị Thập" }),
  makePair("PAIR-86", "R3: Address suffix district conflicts with district field", "NOT_DUPLICATE", "LOW", "District conflict", { addressLine: "123 Nguyễn Thị Thập, Tân Phong, Quận 7", district: "Quận 7" }, { addressLine: "123 Nguyễn Thị Thập, Tân Phong, Quận 1", district: "Quận 1" }),

  makePair("PAIR-87", "R4: Same number, LAND vs FLOOR area", "POSSIBLE_DUPLICATE", "MEDIUM", "Incomparable area semantics -> cannot HIGH", { areaSqm: 100, areaMeasurementType: "LAND" }, { areaSqm: 100, areaMeasurementType: "FLOOR" }),
  makePair("PAIR-88", "R4: Same number, GROSS vs NET area", "POSSIBLE_DUPLICATE", "MEDIUM", "Incomparable area semantics -> cannot HIGH", { areaSqm: 80, areaMeasurementType: "GROSS" }, { areaSqm: 80, areaMeasurementType: "NET" }),
  makePair("PAIR-89", "R4: Unknown area semantics on one side", "POSSIBLE_DUPLICATE", "MEDIUM", "UNKNOWN area semantics -> cannot HIGH", { areaSqm: 100, areaMeasurementType: "UNKNOWN" }, { areaSqm: 100, areaMeasurementType: "FLOOR" }),
  makePair("PAIR-90", "R4: Compatible LAND area within 3%", "DUPLICATE", "HIGH", "Compatible LAND semantics", { areaSqm: 100, areaMeasurementType: "LAND" }, { areaSqm: 102, areaMeasurementType: "LAND" }),
  makePair("PAIR-91", "R4: Compatible FLOOR area, missing address", "POSSIBLE_DUPLICATE", "MEDIUM", "Area compatible but address missing", { areaSqm: 100, areaMeasurementType: "FLOOR", addressLine: null }, { areaSqm: 100, areaMeasurementType: "FLOOR", addressLine: null }),
  makePair("PAIR-92", "R4: Same URL + compatible area, but different wards", "NOT_DUPLICATE", "LOW", "Ward conflict overrides URL", { externalUrl: "https://site.test/p/92", addressLine: "123 Nguyễn Thị Thập, Tân Phong" }, { externalUrl: "https://site.test/p/92", addressLine: "123 Nguyễn Thị Thập, Tân Quy" }),

  // 93-98: R1 (Area Enum), R2 (Province/City), R3 (HIGH Gate) (6 new pairs)
  makePair("PAIR-93", "R1: Identical invalid areaMeasurementType", "POSSIBLE_DUPLICATE", "MEDIUM", "Two identical invalid enums must not be compatible", { areaMeasurementType: "INVALID_TYPE" }, { areaMeasurementType: "INVALID_TYPE" }),
  makePair("PAIR-94", "R2: Province/city conflict", "NOT_DUPLICATE", "LOW", "TP.HCM vs Hà Nội", { province: "TP.HCM" }, { province: "Hà Nội" }),
  makePair("PAIR-95", "R1: Compatible GROSS vs GROSS", "DUPLICATE", "HIGH", "Valid GROSS within 3%", { areaMeasurementType: "GROSS" }, { areaMeasurementType: "GROSS" }),
  makePair("PAIR-96", "R1: Compatible NET vs NET", "DUPLICATE", "HIGH", "Valid NET within 3%", { areaMeasurementType: "NET" }, { areaMeasurementType: "NET" }),
  makePair("PAIR-97", "R1: Numeric areaMeasurementType vs string", "POSSIBLE_DUPLICATE", "MEDIUM", "Numeric enum rejected -> UNKNOWN", { areaMeasurementType: 123 }, { areaMeasurementType: "FLOOR" }),
  makePair("PAIR-98", "R1: Object areaMeasurementType vs object", "POSSIBLE_DUPLICATE", "MEDIUM", "Object enum rejected -> UNKNOWN", { areaMeasurementType: {} }, { areaMeasurementType: {} }),

  // 99-104: R1/R2/R3 (Area matrix + Province/City embedded & missing) (6 new pairs)
  makePair("PAIR-99", "R2: UNKNOWN vs UNKNOWN areaMeasurementType", "POSSIBLE_DUPLICATE", "MEDIUM", "UNKNOWN cannot satisfy HIGH", { areaMeasurementType: "UNKNOWN" }, { areaMeasurementType: "UNKNOWN" }),
  makePair("PAIR-100", "R2: null vs LAND areaMeasurementType", "POSSIBLE_DUPLICATE", "MEDIUM", "null cannot satisfy HIGH", { areaMeasurementType: null }, { areaMeasurementType: "LAND" }),
  makePair("PAIR-101", "R2: INVALID_TYPE vs LAND areaMeasurementType", "POSSIBLE_DUPLICATE", "MEDIUM", "Invalid enum cannot satisfy HIGH", { areaMeasurementType: "INVALID_TYPE" }, { areaMeasurementType: "LAND" }),
  makePair("PAIR-102", "R2: Array vs Array areaMeasurementType", "POSSIBLE_DUPLICATE", "MEDIUM", "Array enum rejected -> UNKNOWN", { areaMeasurementType: [] }, { areaMeasurementType: [] }),
  makePair("PAIR-103", "R1: Missing province on one side", "POSSIBLE_DUPLICATE", "MEDIUM", "Missing province cannot satisfy HIGH", { province: null }, { province: "TP.HCM" }),
  makePair("PAIR-104", "R1: Embedded province conflict in addressLine", "NOT_DUPLICATE", "LOW", "TP.HCM vs Hà Nội in addressLine", { province: null, addressLine: "123 Nguyễn Thị Thập, TP.HCM" }, { province: null, addressLine: "123 Nguyễn Thị Thập, Hà Nội" }),

  // 105-112: R1/R2/R3 Address parser & structured/embedded consistency regressions (8 new pairs)
  makePair("PAIR-105", "R1: Different component ordering", "DUPLICATE", "HIGH", "Province/district first vs street first", { addressLine: "TP.HCM, Quận 7, 123 Nguyễn Thị Thập" }, { addressLine: "123 Nguyễn Thị Thập, Quận 7, TP.HCM" }),
  makePair("PAIR-106", "R2: Structured vs embedded province conflict", "NOT_DUPLICATE", "LOW", "Structured TP.HCM conflicts with embedded Hà Nội", { province: "TP.HCM", addressLine: "123 Nguyễn Thị Thập, Hà Nội" }, { province: "TP.HCM", addressLine: "123 Nguyễn Thị Thập, TP.HCM" }),
  makePair("PAIR-107", "R1: Unknown province vs TP.HCM", "NOT_DUPLICATE", "LOW", "Unknown province conflicts with TP.HCM", { province: "Tỉnh XYZ" }, { province: "TP.HCM" }),
  makePair("PAIR-108", "R1: Unsupported address syntax", "POSSIBLE_DUPLICATE", "MEDIUM", "Unstructured lot description cannot be EXACT/HIGH", { addressLine: "Lô A2 khu dân cư mới" }, { addressLine: "Lô A2 khu dân cư mới" }),
  makePair("PAIR-109", "R1: Same street, different ward in addressLine", "NOT_DUPLICATE", "LOW", "P. Tân Phong vs P. Tân Quy", { addressLine: "123 Nguyễn Thị Thập, P. Tân Phong" }, { addressLine: "123 Nguyễn Thị Thập, P. Tân Quy" }),
  makePair("PAIR-110", "R1: Street only without house number", "POSSIBLE_DUPLICATE", "MEDIUM", "Street-only cannot be EXACT/HIGH", { addressLine: "Đường Nguyễn Thị Thập" }, { addressLine: "Đường Nguyễn Thị Thập" }),
  makePair("PAIR-111", "R3: Missing district on one side", "POSSIBLE_DUPLICATE", "MEDIUM", "Missing district cannot satisfy HIGH", { district: null }, { district: "Quận 7" }),
  makePair("PAIR-112", "R3: URL equality cannot override province conflict", "NOT_DUPLICATE", "LOW", "Same URL but TP.HCM vs Hà Nội", { externalUrl: "https://site.test/p/99", province: "TP.HCM" }, { externalUrl: "https://site.test/p/99", province: "Hà Nội" }),

  // 113-117: R1/R2 Unknown component & duplicate/conflicting admin regressions (5 new pairs)
  makePair("PAIR-113", "R1: Same street, unrecognized city on both sides", "POSSIBLE_DUPLICATE", "MEDIUM", "Unrecognized city cannot become ward or EXACT/HIGH", { addressLine: "123 Nguyễn Thị Thập, Cần Thơ" }, { addressLine: "123 Nguyễn Thị Thập, Cần Thơ" }),
  makePair("PAIR-114", "R1: Same street, different unrecognized cities", "NOT_DUPLICATE", "LOW", "Different unrecognized city segments conflict", { addressLine: "123 Nguyễn Thị Thập, Cần Thơ" }, { addressLine: "123 Nguyễn Thị Thập, Bình Dương" }),
  makePair("PAIR-115", "R1: Duplicate conflicting province in addressLine", "NOT_DUPLICATE", "LOW", "TP.HCM and Hà Nội both in addressLine", { addressLine: "123 Nguyễn Thị Thập, TP.HCM, Hà Nội" }, { addressLine: "123 Nguyễn Thị Thập, TP.HCM" }),
  makePair("PAIR-116", "R1: Unrecognized segment before street", "POSSIBLE_DUPLICATE", "MEDIUM", "Unrecognized prefix cannot become EXACT/HIGH", { addressLine: "Khu A, 123 Nguyễn Thị Thập" }, { addressLine: "Khu A, 123 Nguyễn Thị Thập" }),
  makePair("PAIR-117", "R2: Structured vs embedded district conflict", "NOT_DUPLICATE", "LOW", "Structured Quận 7 conflicts with embedded Quận 1", { district: "Quận 7", addressLine: "123 Nguyễn Thị Thập, Quận 1" }, { district: "Quận 7", addressLine: "123 Nguyễn Thị Thập, Quận 7" }),
];

const CANONICAL_PROPERTY_TYPES = new Set([
  "TOWNHOUSE",
  "VILLA",
  "APARTMENT",
  "SHOPHOUSE",
  "RESIDENTIAL_LAND",
  "PROJECT_LAND",
  "AGRICULTURAL_LAND",
  "OFFICE",
  "RETAIL_SPACE",
  "WAREHOUSE_FACTORY",
  "HOTEL_BOARDING",
  "OTHER",
]);
const DISTRICT_ALIASES = { "q.7": "quan 7", q7: "quan 7", "q.2": "quan 2", q2: "quan 2" };
const HISTORICAL_PARENT_MAP = { "quan 2": "tp thu duc", "quan 9": "tp thu duc" };
const VALID_TX = new Set(["SALE", "RENT"]);
const VALID_AREA_MEASUREMENT_TYPES = new Set(["LAND", "FLOOR", "GROSS", "NET"]);
const PROVINCE_ALIASES = {
  "tp.hcm": "tp hcm",
  "tp hcm": "tp hcm",
  "ho chi minh": "tp hcm",
  hcm: "tp hcm",
  "ha noi": "ha noi",
  hn: "ha noi",
};
const VALID_PROVINCES = new Set(Object.values(PROVINCE_ALIASES));

function normalizeAreaMeasurementType(raw) {
  if (typeof raw !== "string") return { type: "UNKNOWN", valid: false };
  const upper = raw.trim().toUpperCase();
  if (VALID_AREA_MEASUREMENT_TYPES.has(upper)) {
    return { type: upper, valid: true };
  }
  return { type: "UNKNOWN", valid: false };
}

function normProvince(s) {
  const n = norm(s).replace(/\./g, "");
  return PROVINCE_ALIASES[n] ?? PROVINCE_ALIASES[norm(s)] ?? n;
}

function norm(s) {
  if (typeof s !== "string") return "";
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function normDistrict(s) {
  const n = norm(s).replace(/\./g, "");
  return DISTRICT_ALIASES[n] ?? DISTRICT_ALIASES[norm(s)] ?? n;
}

function normUrl(u) {
  if (typeof u !== "string" || !u.trim()) return "";
  try {
    const parsed = new URL(u.trim());
    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`.toLowerCase();
  } catch {
    return "";
  }
}

function extractUnitToken(title) {
  const m = norm(title).match(/\b([a-z]\d{1,2}\.\d{2}|t\d+-\d{2}\.\d{2}|p\.\d{3,4})\b/);
  return m ? m[1] : null;
}

function extractFloorOnly(title) {
  const m = norm(title).match(/\b(?:lau|tang)\s*(\d+)\b/);
  return m ? m[1] : null;
}

export function parseAddress(raw) {
  const n = norm(raw);
  if (!n) return null;
  const parts = n.split(",").map((p) => p.trim()).filter(Boolean);
  let main = "";
  let ward = null;
  let district = null;
  let province = null;
  const unrecognizedSegments = [];
  let duplicateComponents = false;

  for (const seg of parts) {
    const segNoDot = seg.replace(/\./g, "").replace(/\s+/g, " ").trim();
    if (PROVINCE_ALIASES[segNoDot] || PROVINCE_ALIASES[seg]) {
      const p = normProvince(seg);
      if (province && province !== p) duplicateComponents = true;
      province = p;
    } else if (/^(?:tinh|thanh pho)\s+/.test(segNoDot)) {
      const p = normProvince(segNoDot);
      if (province && province !== p) duplicateComponents = true;
      province = p;
    } else if (/^(?:q\.?\s*\d+|quan\s+|h\.?\s+|huyen\s+|tx\.?\s+|thi xa\s+|tp\.?\s*thu duc\b)/.test(seg) || DISTRICT_ALIASES[segNoDot]) {
      const d = normDistrict(seg);
      if (district && district !== d) duplicateComponents = true;
      district = d;
    } else if (/^(?:p\.?\s+|phuong\s+|x\.?\s+|xa\s+|tt\.?\s+|thi tran\s+)/.test(seg)) {
      const w = seg.replace(/^(?:p\.?\s+|phuong\s+|x\.?\s+|xa\s+|tt\.?\s+|thi tran\s+)/, "").trim();
      if (ward && ward !== w) duplicateComponents = true;
      ward = w;
    } else if (!main && /^\d+(?:\/\d+)*\s+/.test(seg.replace(/(^|\s)(?:d\.|duong)(?=\s|$)/g, "$1duong"))) {
      main = seg;
    } else if (!main && /^(?:d\.|duong)\s+/.test(seg)) {
      main = seg;
    } else {
      unrecognizedSegments.push(seg);
    }
  }

  if (!main) {
    return {
      houseNumber: null,
      street: "",
      ward,
      district,
      province,
      normalizedMain: "",
      unrecognizedSegments,
      duplicateComponents,
      hasUnrecognized: unrecognizedSegments.length > 0,
    };
  }

  const normalizedMain = main.replace(/(^|\s)(?:d\.|duong)(?=\s|$)/g, "$1duong").replace(/\s+/g, " ").trim();
  const numMatch = normalizedMain.match(/^(\d+(?:\/\d+)*)\s+(.+)$/);
  if (numMatch) {
    const street = numMatch[2].replace(/^duong\s+/, "").trim();
    return {
      houseNumber: numMatch[1],
      street,
      ward,
      district,
      province,
      normalizedMain,
      unrecognizedSegments,
      duplicateComponents,
      hasUnrecognized: unrecognizedSegments.length > 0,
    };
  }
  return {
    houseNumber: null,
    street: normalizedMain.replace(/^duong\s+/, "").trim(),
    ward,
    district,
    province,
    normalizedMain,
    unrecognizedSegments,
    duplicateComponents,
    hasUnrecognized: unrecognizedSegments.length > 0,
  };
}

export function classifyAddress(rawA, rawB) {
  const pa = parseAddress(rawA);
  const pb = parseAddress(rawB);
  if (!pa || !pb) return "UNKNOWN";
  if (pa.duplicateComponents || pb.duplicateComponents) return "CONFLICT";
  if (pa.province && pb.province && pa.province !== pb.province) return "CONFLICT";
  if (pa.ward && pb.ward && pa.ward !== pb.ward) return "CONFLICT";
  if (pa.district && pb.district && pa.district !== pb.district) return "CONFLICT";
  if (
    pa.unrecognizedSegments.length > 0 &&
    pb.unrecognizedSegments.length > 0 &&
    pa.unrecognizedSegments.join("|") !== pb.unrecognizedSegments.join("|")
  ) {
    return "CONFLICT";
  }
  if (pa.houseNumber && pb.houseNumber) {
    if (pa.houseNumber !== pb.houseNumber || pa.street !== pb.street) return "CONFLICT";
    if (pa.hasUnrecognized || pb.hasUnrecognized) return "PARTIAL";
    if ((pa.ward && !pb.ward) || (!pa.ward && pb.ward)) return "PARTIAL";
    return "EXACT";
  }
  if (pa.street && pb.street && pa.street !== pb.street) return "CONFLICT";
  return "PARTIAL";
}

export function evaluatePair(a, b) {
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) || Array.isArray(b)) {
    return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, signals: [], reason: "Malformed record" };
  }

  const txA = typeof a.transactionType === "string" && VALID_TX.has(a.transactionType) ? a.transactionType : null;
  const txB = typeof b.transactionType === "string" && VALID_TX.has(b.transactionType) ? b.transactionType : null;
  if (txA && txB && txA !== txB) {
    return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, signals: [], reason: "TransactionType conflict" };
  }

  const rawPtA = typeof a.propertyTypeCode === "string" ? a.propertyTypeCode.trim().toUpperCase() : "";
  const rawPtB = typeof b.propertyTypeCode === "string" ? b.propertyTypeCode.trim().toUpperCase() : "";
  const ptA = CANONICAL_PROPERTY_TYPES.has(rawPtA) ? rawPtA : null;
  const ptB = CANONICAL_PROPERTY_TYPES.has(rawPtB) ? rawPtB : null;
  if (ptA && ptB && ptA !== ptB) {
    return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, signals: [], reason: "PropertyTypeCode conflict" };
  }

  let ambiguousFloor = false;
  if (ptA === "APARTMENT" && ptB === "APARTMENT") {
    const unitA = extractUnitToken(a.title);
    const unitB = extractUnitToken(b.title);
    if (unitA && unitB && unitA !== unitB) {
      return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, signals: [], reason: "Apartment unit mismatch" };
    }
    if (!unitA && !unitB) {
      const fA = extractFloorOnly(a.title);
      const fB = extractFloorOnly(b.title);
      if (fA && fB && fA !== fB) ambiguousFloor = true;
    }
  }

  const pa = parseAddress(a.addressLine);
  const pb = parseAddress(b.addressLine);
  const provA = normProvince(a.province);
  const provB = normProvince(b.province);
  const embProvA = pa?.province || "";
  const embProvB = pb?.province || "";
  if ((provA && embProvA && provA !== embProvA) || (provB && embProvB && provB !== embProvB)) {
    return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, signals: [], reason: "Structured vs embedded province conflict" };
  }
  if (provA && provB && provA !== provB) {
    return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, signals: [], reason: "Province conflict" };
  }

  const distA = normDistrict(a.district);
  const distB = normDistrict(b.district);
  const embDistA = pa?.district || "";
  const embDistB = pb?.district || "";
  if ((distA && embDistA && distA !== embDistA) || (distB && embDistB && distB !== embDistB)) {
    return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, signals: [], reason: "Structured vs embedded district conflict" };
  }
  let historicalBoundaryMatch = false;
  if (distA && distB && distA !== distB) {
    if (HISTORICAL_PARENT_MAP[distA] === distB || HISTORICAL_PARENT_MAP[distB] === distA) {
      historicalBoundaryMatch = true;
    } else {
      return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, signals: [], reason: "District conflict" };
    }
  }

  const addrStatus = classifyAddress(a.addressLine, b.addressLine);
  if (addrStatus === "CONFLICT") {
    return { level: "LOW", decision: "NOT_DUPLICATE", score: 0, signals: [], reason: "Address contradiction" };
  }

  const areaA = typeof a.areaSqm === "number" && Number.isFinite(a.areaSqm) && a.areaSqm > 0 ? a.areaSqm : null;
  const areaB = typeof b.areaSqm === "number" && Number.isFinite(b.areaSqm) && b.areaSqm > 0 ? b.areaSqm : null;
  const semA = normalizeAreaMeasurementType(a.areaMeasurementType);
  const semB = normalizeAreaMeasurementType(b.areaMeasurementType);
  const areaComparable = semA.valid && semB.valid && semA.type === semB.type;
  let areaMatch = false;
  let areaPenalty = 0;
  if (areaA && areaB && areaComparable) {
    const diff = Math.abs(areaA - areaB) / Math.max(areaA, areaB);
    if (diff <= 0.03) areaMatch = true;
    else if (diff > 0.15) areaPenalty = -25;
  }

  let score = areaPenalty;
  const signals = [];

  const urlA = normUrl(a.externalUrl);
  const urlB = normUrl(b.externalUrl);
  if (urlA && urlB && urlA === urlB) {
    score += 35;
    signals.push("exact_url");
  }

  if (addrStatus === "EXACT") {
    score += 45;
    signals.push("exact_address");
  } else if (addrStatus === "PARTIAL") {
    score += 30;
    signals.push("partial_address");
  }
  if (distA && distB && distA === distB) {
    score += 15;
    signals.push("same_district");
  }

  if (areaMatch) {
    score += 25;
    signals.push("area_match");
  }

  const priceA = typeof a.priceVnd === "number" && Number.isFinite(a.priceVnd) && a.priceVnd > 0 ? a.priceVnd : null;
  const priceB = typeof b.priceVnd === "number" && Number.isFinite(b.priceVnd) && b.priceVnd > 0 ? b.priceVnd : null;
  if (priceA && priceB) {
    const diff = Math.abs(priceA - priceB) / Math.max(priceA, priceB);
    if (diff <= 0.1) {
      score += 15;
      signals.push("price_near");
    }
  }

  const tokensA = new Set(norm(a.title).split(" ").filter((t) => t.length > 1));
  const tokensB = new Set(norm(b.title).split(" ").filter((t) => t.length > 1));
  const inter = [...tokensA].filter((t) => tokensB.has(t)).length;
  const jaccard = inter / Math.max(1, new Set([...tokensA, ...tokensB]).size);
  if (jaccard >= 0.4) {
    score += 15;
    signals.push("title_overlap");
  }

  const hasIndependentIdentity =
    Boolean(txA && txB && txA === txB) &&
    Boolean(ptA && ptB && ptA === ptB) &&
    Boolean(provA && provB && provA === provB && VALID_PROVINCES.has(provA)) &&
    Boolean(distA && distB && !historicalBoundaryMatch) &&
    addrStatus === "EXACT" &&
    !pa?.hasUnrecognized &&
    !pb?.hasUnrecognized &&
    !pa?.duplicateComponents &&
    !pb?.duplicateComponents &&
    areaComparable &&
    areaMatch;
  if (!ambiguousFloor && score >= 80 && hasIndependentIdentity) {
    return { level: "HIGH", decision: "DUPLICATE", score, signals };
  }
  if (score >= 45) {
    return { level: "MEDIUM", decision: "POSSIBLE_DUPLICATE", score, signals };
  }
  return { level: "LOW", decision: "NOT_DUPLICATE", score, signals };
}

const labels = ["DUPLICATE", "POSSIBLE_DUPLICATE", "NOT_DUPLICATE"];
const matrix = Object.fromEntries(labels.map((e) => [e, Object.fromEntries(labels.map((a) => [a, 0]))]));
const failures = [];
let matchedBoth = 0;
let fpAutoMerge = 0;
let fnAutoMerge = 0;
let fnDupDetection = 0;
let tpHigh = 0;
let tpDupAny = 0;
let fpDupAny = 0;

const injectDecisionMismatch = process.argv.includes("--inject-decision-mismatch");
const injectTierMismatch = process.argv.includes("--inject-tier-mismatch");
const injectExpectedCorruption = process.argv.includes("--inject-expected-corruption");
const injectDuplicateId = process.argv.includes("--inject-duplicate-id");
const injectMissingExpected = process.argv.includes("--inject-missing-expected");

const pairsToEvaluate = SYNTHETIC_PAIRS.map((p, idx) => {
  if (injectDuplicateId && idx === 1) return { ...p, id: SYNTHETIC_PAIRS[0].id };
  if (injectExpectedCorruption && idx === 0) return { ...p, expected: "INVALID_DECISION" };
  if (injectMissingExpected && idx === 0) return { ...p, expectedTier: undefined };
  return p;
});

const seenIds = new Set();
let harnessSchemaError = false;
const VALID_DECISIONS = new Set(["DUPLICATE", "POSSIBLE_DUPLICATE", "NOT_DUPLICATE"]);
const VALID_TIERS = new Set(["HIGH", "MEDIUM", "LOW"]);

for (const p of pairsToEvaluate) {
  if (!p.id || seenIds.has(p.id)) {
    console.error(`Harness error: duplicate or missing pair ID: ${p.id}`);
    harnessSchemaError = true;
  }
  seenIds.add(p.id);
  if (!VALID_DECISIONS.has(p.expected) || !VALID_TIERS.has(p.expectedTier)) {
    console.error(`Harness error: invalid/missing expected decision or tier on ${p.id}`);
    harnessSchemaError = true;
  }
  const res = evaluatePair(p.a, p.b);
  if (injectDecisionMismatch && p.id === "PAIR-01") {
    res.decision = "NOT_DUPLICATE";
  }
  if (injectTierMismatch && p.id === "PAIR-01") {
    res.level = "LOW";
  }
  if (VALID_DECISIONS.has(p.expected)) {
    matrix[p.expected][res.decision]++;
  }
  if (res.decision === p.expected && res.level === p.expectedTier) {
    matchedBoth++;
  } else {
    failures.push({ id: p.id, category: p.category, expected: `${p.expected}/${p.expectedTier}`, actual: `${res.decision}/${res.level}`, score: res.score, signals: res.signals });
  }
  if (res.decision === "DUPLICATE" && p.expected !== "DUPLICATE") fpAutoMerge++;
  if (p.expected === "DUPLICATE" && res.decision !== "DUPLICATE") fnAutoMerge++;
  if (p.expected !== "NOT_DUPLICATE" && res.decision === "NOT_DUPLICATE") fnDupDetection++;
  if (res.decision === "DUPLICATE" && p.expected === "DUPLICATE") tpHigh++;
  if (p.expected !== "NOT_DUPLICATE" && res.decision !== "NOT_DUPLICATE") tpDupAny++;
  if (p.expected === "NOT_DUPLICATE" && res.decision !== "NOT_DUPLICATE") fpDupAny++;
}

const totalDupExpected = SYNTHETIC_PAIRS.filter((p) => p.expected === "DUPLICATE").length;
const totalPositiveExpected = SYNTHETIC_PAIRS.filter((p) => p.expected !== "NOT_DUPLICATE").length;

console.log(`Total pairs: ${SYNTHETIC_PAIRS.length}, Exact (decision+tier) matches: ${matchedBoth}/${SYNTHETIC_PAIRS.length}`);
console.table(matrix);
console.log({
  autoMergePrecision: Number((tpHigh / Math.max(1, tpHigh + fpAutoMerge)).toFixed(4)),
  autoMergeRecall: Number((tpHigh / Math.max(1, totalDupExpected)).toFixed(4)),
  duplicateDetectionPrecision: Number((tpDupAny / Math.max(1, tpDupAny + fpDupAny)).toFixed(4)),
  duplicateDetectionRecall: Number((tpDupAny / Math.max(1, totalPositiveExpected)).toFixed(4)),
  falsePositiveAutoMerges: fpAutoMerge,
  falseNegativesAutoMerge: fnAutoMerge,
  falseNegativesDuplicateDetection: fnDupDetection,
});

if (failures.length > 0) {
  console.table(failures);
}
if (
  harnessSchemaError ||
  fpAutoMerge > 0 ||
  fnAutoMerge > 0 ||
  matchedBoth !== pairsToEvaluate.length ||
  pairsToEvaluate.length !== 117
) {
  console.error("Validation FAILED: strict harness assertions did not pass.");
  process.exitCode = 1;
}
