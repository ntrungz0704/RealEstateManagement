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
    deleteProperty: vi.fn(),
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

function renderListPage(initialUrl = "/properties") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialUrl]}>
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

describe("PBI-007 Frontend Advanced Search, Filter Chips & URL State", () => {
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

  it("reads initial filters from URL, renders active chips, and supports removing one chip or clearing all", async () => {
    renderListPage(
      "/properties?keyword=Qu%E1%BA%ADn%207&transactionType=SALE&propertyTypeCode=TOWNHOUSE",
    );

    await waitFor(() => {
      expect(propertyApi.listProperties).toHaveBeenCalledWith(
        expect.objectContaining({
          keyword: "Quận 7",
          transactionType: "SALE",
          propertyTypeCode: "TOWNHOUSE",
          page: 1,
        }),
      );
    });

    expect(await screen.findByText('Từ khóa: "Quận 7"')).toBeTruthy();
    expect(screen.getByText("Giao dịch: Bán")).toBeTruthy();
    expect(screen.getByText("Loại hình: Nhà phố")).toBeTruthy();

    // Remove single chip
    fireEvent.click(
      screen.getByRole("button", { name: "Xóa bộ lọc Giao dịch: Bán" }),
    );
    await waitFor(() => {
      expect(propertyApi.listProperties).toHaveBeenLastCalledWith(
        expect.objectContaining({
          keyword: "Quận 7",
          propertyTypeCode: "TOWNHOUSE",
          transactionType: undefined,
        }),
      );
    });

    // Clear all
    fireEvent.click(screen.getByRole("button", { name: "Xóa bộ lọc" }));
    await waitFor(() => {
      expect(propertyApi.listProperties).toHaveBeenLastCalledWith(
        expect.objectContaining({
          keyword: undefined,
          propertyTypeCode: undefined,
        }),
      );
    });
  });

  it("updates filters via controls and resets page to 1", async () => {
    renderListPage("/properties?page=3");

    const txSelect = await screen.findByLabelText("Lọc loại giao dịch");
    fireEvent.change(txSelect, { target: { value: "RENT" } });

    await waitFor(() => {
      expect(propertyApi.listProperties).toHaveBeenLastCalledWith(
        expect.objectContaining({
          transactionType: "RENT",
          page: 1,
        }),
      );
    });
  });
});
