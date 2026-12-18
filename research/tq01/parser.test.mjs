import assert from "node:assert/strict";
import { parseAddress, classifyAddress, evaluatePair } from "./evaluate_tq01.mjs";

// 1. Standard Vietnamese address
const p1 = parseAddress("123 Nguyễn Thị Thập, P. Tân Phong, Quận 7, TP.HCM");
assert.equal(p1.houseNumber, "123");
assert.equal(p1.street, "nguyen thi thap");
assert.equal(p1.ward, "tan phong");
assert.equal(p1.district, "quan 7");
assert.equal(p1.province, "tp hcm");
assert.deepEqual(p1.unrecognizedSegments, []);
assert.equal(p1.duplicateComponents, false);

// 2. Different component ordering
const p2 = parseAddress("TP.HCM, Q.7, P. Tân Phong, 123 Nguyễn Thị Thập");
assert.equal(p2.houseNumber, "123");
assert.equal(p2.street, "nguyen thi thap");
assert.equal(p2.ward, "tan phong");
assert.equal(p2.district, "quan 7");
assert.equal(p2.province, "tp hcm");
assert.equal(classifyAddress("123 Nguyễn Thị Thập, P. Tân Phong, Quận 7, TP.HCM", "TP.HCM, Q.7, P. Tân Phong, 123 Nguyễn Thị Thập"), "EXACT");

// 3. Unrecognized segment must NOT become ward
const p3 = parseAddress("123 Nguyễn Thị Thập, Cần Thơ");
assert.equal(p3.ward, null);
assert.deepEqual(p3.unrecognizedSegments, ["can tho"]);
assert.equal(p3.hasUnrecognized, true);
assert.equal(classifyAddress("123 Nguyễn Thị Thập, Cần Thơ", "123 Nguyễn Thị Thập, Cần Thơ"), "PARTIAL");

// 4. Duplicate conflicting province
const p4 = parseAddress("123 Nguyễn Thị Thập, TP.HCM, Hà Nội");
assert.equal(p4.duplicateComponents, true);
assert.equal(classifyAddress("123 Nguyễn Thị Thập, TP.HCM, Hà Nội", "123 Nguyễn Thị Thập, TP.HCM"), "CONFLICT");

// 5. Malformed / null / empty
assert.equal(parseAddress(null), null);
assert.equal(parseAddress(""), null);
assert.equal(classifyAddress(null, "123 Nguyễn Thị Thập"), "UNKNOWN");

// 6. End-to-end HIGH gate fail-closed
const rUnknownCity = evaluatePair(
  { transactionType: "SALE", propertyTypeCode: "TOWNHOUSE", province: "TP.HCM", district: "Quận 7", addressLine: "123 Nguyễn Thị Thập, Cần Thơ", areaSqm: 100, areaMeasurementType: "FLOOR" },
  { transactionType: "SALE", propertyTypeCode: "TOWNHOUSE", province: "TP.HCM", district: "Quận 7", addressLine: "123 Nguyễn Thị Thập, Cần Thơ", areaSqm: 100, areaMeasurementType: "FLOOR" },
);
assert.equal(rUnknownCity.decision, "POSSIBLE_DUPLICATE");
assert.equal(rUnknownCity.level, "MEDIUM");

console.log("parser.test.mjs: ALL PASSED");
