import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PropertyListPage } from "../src/modules/property/PropertyListPage";
import * as propertyApi from "../src/modules/property/property.api";
import * as sourceApi from "../src/modules/source/source.api";

vi.mock("../src/modules/property/property.api", async () => {
  const actual = await vi.importActual<
    typeof import("../src/modules/property/property.api")
  >("../src/modules/property/property.api");
  return {
    ...actual,
    listProperties: vi.fn(),
    listPropertyTypes: vi.fn(),
    parseNaturalLanguageSearch: vi.fn(),
  };
});

vi.mock("../src/modules/source/source.api", async () => {
  const actual = await vi.importActual<
    typeof import("../src/modules/source/source.api")
  >("../src/modules/source/source.api");
  return {
    ...actual,
    listSources: vi.fn(),
  };
});

function renderListPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/properties"]}>
        <Routes>
          <Route
            path="/properties"
            element={<PropertyListPage onSessionExpired={vi.fn()} />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("PBI-008 Frontend Instant Natural Language Search", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(propertyApi.listPropertyTypes).mockResolvedValue([
      {
        code: "TOWNHOUSE",
        categoryGroup: "RESIDENTIAL",
        displayName: "Nhà phố",
        isDefault: true,
        isActive: true,
        sortOrder: 1,
        customFields: [],
      },
    ]);
    vi.mocked(sourceApi.listSources).mockResolvedValue([]);
    vi.mocked(propertyApi.listProperties).mockResolvedValue({
      items: [],
      pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
    });
  });

  it("auto-applies parsed criteria immediately on submit without confirmation button and updates search when removing a chip", async () => {
    vi.mocked(propertyApi.parseNaturalLanguageSearch).mockResolvedValueOnce({
      originalQuery: "nhà phố quận 7 dưới 8 tỷ",
      normalizedQuery: "nhà phố quận 7 dưới 8 tỷ",
      status: "STRUCTURED",
      filters: {
        propertyTypeCode: "TOWNHOUSE",
        district: "Quận 7",
        maxPrice: 8_000_000_000,
      },
      recognizedTerms: [
        {
          sourceText: "nhà phố",
          filterKey: "propertyTypeCode",
          parsedValue: "TOWNHOUSE",
          displayLabel: "Loại hình: Nhà phố",
        },
        {
          sourceText: "quận 7",
          filterKey: "district",
          parsedValue: "Quận 7",
          displayLabel: "Khu vực: Quận 7",
        },
        {
          sourceText: "dưới 8 tỷ",
          filterKey: "maxPrice",
          parsedValue: 8_000_000_000,
          displayLabel: "Giá tối đa: 8 tỷ",
        },
      ],
      unrecognizedTerms: [],
      warnings: [],
    });

    renderListPage();

    const nlInput = await screen.findByLabelText("Tìm kiếm ngôn ngữ tự nhiên");
    fireEvent.change(nlInput, {
      target: { value: "nhà phố quận 7 dưới 8 tỷ" },
    });
    const searchBtns = screen.getAllByRole("button", { name: "Tìm kiếm" });
    fireEvent.click(searchBtns[0]!);

    expect(await screen.findByTestId("nl-review-panel")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Xác nhận & Tìm kiếm/i })).toBeNull();

    await waitFor(() => {
      expect(propertyApi.listProperties).toHaveBeenCalledWith(
        expect.objectContaining({
          propertyTypeCode: "TOWNHOUSE",
          district: "Quận 7",
          maxPrice: 8_000_000_000,
        }),
      );
    });

    // Removing District chip immediately updates search filters
    fireEvent.click(
      screen.getByRole("button", { name: "Gỡ tiêu chí Khu vực: Quận 7" }),
    );

    await waitFor(() => {
      const lastCall =
        vi.mocked(propertyApi.listProperties).mock.calls.at(-1)?.[0];
      expect(lastCall?.propertyTypeCode).toBe("TOWNHOUSE");
      expect(lastCall?.district).toBeUndefined();
    });
  });

  it("shows FTS5 fallback notice and executes ftsQuery immediately", async () => {
    vi.mocked(propertyApi.parseNaturalLanguageSearch).mockResolvedValueOnce({
      originalQuery: "gần công viên thoáng mát",
      normalizedQuery: "gần công viên thoáng mát",
      status: "FALLBACK",
      filters: {},
      recognizedTerms: [],
      unrecognizedTerms: ["gần công viên thoáng mát"],
      warnings: [],
      ftsQuery: "gần công viên thoáng mát",
    });

    renderListPage();

    const nlInput = await screen.findByLabelText("Tìm kiếm ngôn ngữ tự nhiên");
    fireEvent.change(nlInput, {
      target: { value: "gần công viên thoáng mát" },
    });
    const searchBtns = screen.getAllByRole("button", { name: "Tìm kiếm" });
    fireEvent.click(searchBtns[0]!);

    expect(await screen.findByText(/Tìm kiếm toàn văn \(FTS5\)/)).toBeTruthy();
    await waitFor(() => {
      expect(propertyApi.listProperties).toHaveBeenCalledWith(
        expect.objectContaining({
          ftsQuery: "gần công viên thoáng mát",
        }),
      );
    });
  });
});
