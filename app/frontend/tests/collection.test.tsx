import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { UrlCollectionPanel } from "../src/modules/collection/UrlCollectionPanel";

describe("WP-08 Frontend UrlCollectionPanel", () => {
  it("scans a URL, displays extracted preview & TQ-01 status, and confirms creating a property", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(
      async (input) => {
        const url = String(input);
        if (url.endsWith("/api/v1/collection/scan")) {
          return new Response(
            JSON.stringify({
              ok: true,
              data: {
                finalUrl: "https://example.com/nha-pho-1",
                adapterId: "generic-html",
                adapterName: "Generic HTML Adapter",
                hasExtractedData: true,
                extracted: {
                  adapterId: "generic-html",
                  adapterName: "Generic HTML Adapter",
                  sourceUrl: "https://example.com/nha-pho-1",
                  title: { value: "Nhà phố mẫu 60m2", method: "json-ld" },
                  description: { value: "Mô tả mẫu", method: "open-graph" },
                  priceRaw: { value: "6.5 tỷ", method: "text-pattern" },
                  areaRaw: { value: "60 m2", method: "text-pattern" },
                  transactionTypeRaw: { value: "SALE", method: "text-pattern" },
                  propertyTypeRaw: { value: "TOWNHOUSE", method: "text-pattern" },
                  addressRaw: { value: "100 Trường Chinh, Tân Bình", method: "json-ld" },
                  provinceRaw: { value: "TP Hồ Chí Minh", method: "json-ld" },
                  districtRaw: { value: "Tân Bình", method: "json-ld" },
                  wardRaw: { value: null, method: "not-found" },
                  streetRaw: { value: null, method: "not-found" },
                  contactNameRaw: { value: null, method: "not-found" },
                  contactPhoneRaw: { value: null, method: "not-found" },
                  sourceListingId: { value: null, method: "not-found" },
                  imageUrls: [],
                },
                normalized: {
                  title: "Nhà phố mẫu 60m2",
                  transactionType: "SALE",
                  propertyTypeCode: "TOWNHOUSE",
                  priceVnd: 6500000000,
                  areaSqm: 60,
                  province: "TP Hồ Chí Minh",
                  district: "Tân Bình",
                  ward: null,
                  street: null,
                  fullAddress: "100 Trường Chinh, Tân Bình",
                  notes: "Mô tả mẫu",
                  contactName: null,
                  contactPhone: null,
                  sourceUrl: "https://example.com/nha-pho-1",
                  sourceListingId: null,
                  imageUrls: [],
                },
                duplicate: {
                  classification: "LOW",
                  score: null,
                  reason: "Không phát hiện bất động sản trùng lặp.",
                  signals: [],
                  candidate: null,
                },
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url.endsWith("/api/v1/collection/confirm-create")) {
          return new Response(
            JSON.stringify({
              ok: true,
              data: {
                propertyId: "prop-new-1",
                propertyCode: "BDS-9999",
                sourceRecordId: "sr-1",
                idempotentReplay: false,
              },
            }),
            { status: 201, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response("{}", { status: 404 });
      },
    );

    render(
      <MemoryRouter>
        <UrlCollectionPanel />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText("URL bất động sản công khai"), {
      target: { value: "https://example.com/nha-pho-1" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Thu thập & Xem trước/i }),
    );

    await waitFor(() => {
      expect(screen.getByText(/Kiểm tra trùng lặp \(TQ-01\): LOW/i)).toBeTruthy();
    });

    fireEvent.click(
      screen.getByRole("button", { name: /Xác nhận tạo BĐS mới/i }),
    );

    await waitFor(() => {
      expect(screen.getByText(/BDS-9999/i)).toBeTruthy();
    });

    fetchMock.mockRestore();
  });
});
