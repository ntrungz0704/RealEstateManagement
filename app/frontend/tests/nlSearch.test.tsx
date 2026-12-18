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

describe("PBI-008 Frontend 4-step Natural Language Search", () => {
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

  it("parses query, shows review panel without auto-searching, allows chip removal, and executes search only after confirmation", async () => {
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
    fireEvent.click(screen.getByRole("button", { name: "Phân tích" }));

    expect(await screen.findByTestId("nl-review-panel")).toBeTruthy();
    expect(screen.getByText("Loại hình: Nhà phố")).toBeTruthy();
    expect(screen.getByText("Khu vực: Quận 7")).toBeTruthy();

    // Search must NOT execute before explicit confirmation
    expect(propertyApi.listProperties).toHaveBeenCalledTimes(1);

    // User removes District chip before confirming
    fireEvent.click(
      screen.getByRole("button", { name: "Gỡ tiêu chí Khu vực: Quận 7" }),
    );

    // Explicit confirmation
    fireEvent.click(
      screen.getByRole("button", { name: "Xác nhận & Tìm kiếm" }),
    );

    await waitFor(() => {
      expect(propertyApi.listProperties).toHaveBeenLastCalledWith(
        expect.objectContaining({
          propertyTypeCode: "TOWNHOUSE",
          maxPrice: 8_000_000_000,
          district: undefined,
        }),
      );
    });
  });

  it("shows FTS5 fallback notice and executes ftsQuery on confirmation", async () => {
    vi.mocked(propertyApi.parseNaturalLanguageSearch).mockResolvedValueOnce({
      originalQuery: "view sông yên tĩnh",
      normalizedQuery: "view sông yên tĩnh",
      status: "FALLBACK",
      filters: {},
      recognizedTerms: [],
      unrecognizedTerms: ["view sông yên tĩnh"],
      warnings: [],
      ftsQuery: "view sông yên tĩnh",
    });

    renderListPage();

    const nlInput = await screen.findByLabelText("Tìm kiếm ngôn ngữ tự nhiên");
    fireEvent.change(nlInput, { target: { value: "view sông yên tĩnh" } });
    fireEvent.click(screen.getByRole("button", { name: "Phân tích" }));

    expect(await screen.findByText(/Tìm kiếm toàn văn \(FTS5\)/i)).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: "Xác nhận & Tìm kiếm" }),
    );

    await waitFor(() => {
      expect(propertyApi.listProperties).toHaveBeenLastCalledWith(
        expect.objectContaining({
          ftsQuery: "view sông yên tĩnh",
        }),
      );
    });
  });

  it("editing the query invalidates the previous preview so stale criteria cannot be confirmed", async () => {
    vi.mocked(propertyApi.parseNaturalLanguageSearch).mockResolvedValueOnce({
      originalQuery: "nhà phố quận 7",
      normalizedQuery: "nhà phố quận 7",
      status: "STRUCTURED",
      filters: { propertyTypeCode: "TOWNHOUSE" },
      recognizedTerms: [
        {
          sourceText: "nhà phố",
          filterKey: "propertyTypeCode",
          parsedValue: "TOWNHOUSE",
          displayLabel: "Loại: Nhà phố",
        },
      ],
      unrecognizedTerms: [],
      warnings: [],
      ftsQuery: undefined,
    });

    renderListPage();
    const nlInput = await screen.findByLabelText("Tìm kiếm ngôn ngữ tự nhiên");
    fireEvent.change(nlInput, { target: { value: "nhà phố quận 7" } });
    fireEvent.click(screen.getByRole("button", { name: "Phân tích" }));

    expect(await screen.findByText("Loại: Nhà phố")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Xác nhận & Tìm kiếm" }),
    ).toBeTruthy();

    // Edit query -> preview and confirm button must disappear
    fireEvent.change(nlInput, { target: { value: "biệt thự quận 2" } });
    expect(screen.queryByText("Loại: Nhà phố")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Xác nhận & Tìm kiếm" }),
    ).toBeNull();
  });

  it("canceling a preview while a parse request is pending prevents the late response from restoring the preview", async () => {
    let resolvePending!: (
      value: propertyApi.NaturalLanguageParseResult,
    ) => void;
    const pendingPromise = new Promise<propertyApi.NaturalLanguageParseResult>(
      (resolve) => {
        resolvePending = resolve;
      },
    );

    vi.mocked(propertyApi.parseNaturalLanguageSearch)
      .mockResolvedValueOnce({
        originalQuery: "nhà phố",
        normalizedQuery: "nhà phố",
        status: "STRUCTURED",
        filters: { propertyTypeCode: "TOWNHOUSE" },
        recognizedTerms: [
          {
            sourceText: "nhà phố",
            filterKey: "propertyTypeCode",
            parsedValue: "TOWNHOUSE",
            displayLabel: "Loại: Nhà phố",
          },
        ],
        unrecognizedTerms: [],
        warnings: [],
        ftsQuery: undefined,
      })
      .mockReturnValueOnce(pendingPromise);

    renderListPage();
    const nlInput = await screen.findByLabelText("Tìm kiếm ngôn ngữ tự nhiên");

    // 1. First parse succeeds and shows preview
    fireEvent.change(nlInput, { target: { value: "nhà phố" } });
    fireEvent.click(screen.getByRole("button", { name: "Phân tích" }));
    expect(await screen.findByText("Loại: Nhà phố")).toBeTruthy();

    // 2. Start a second parse (pending), then cancel
    fireEvent.click(screen.getByRole("button", { name: "Phân tích" }));
    fireEvent.click(screen.getByRole("button", { name: "Hủy phân tích" }));
    expect(screen.queryByText("Loại: Nhà phố")).toBeNull();

    // 3. Resolve the pending request -> preview must stay cleared
    resolvePending({
      originalQuery: "biệt thự",
      normalizedQuery: "biệt thự",
      status: "STRUCTURED",
      filters: { propertyTypeCode: "VILLA" },
      recognizedTerms: [
        {
          sourceText: "biệt thự",
          filterKey: "propertyTypeCode",
          parsedValue: "VILLA",
          displayLabel: "Loại: Biệt thự",
        },
      ],
      unrecognizedTerms: [],
      warnings: [],
      ftsQuery: undefined,
    });

    await waitFor(() => {
      expect(screen.queryByText("Loại: Biệt thự")).toBeNull();
    });
    expect(
      screen.queryByRole("button", { name: "Xác nhận & Tìm kiếm" }),
    ).toBeNull();
  });
});
