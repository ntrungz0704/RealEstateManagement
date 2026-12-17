import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PropertyDetailPage } from "../src/modules/property/PropertyDetailPage";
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
    getPropertyById: vi.fn(),
    listPropertyMedia: vi.fn(),
    getPropertyVerification: vi.fn(),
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

  it("preserves full search/filter/sort/page state when navigating to Property Detail and clicking Quay lại danh sách", async () => {
    const sampleProp: propertyApi.PropertyProfile = {
      id: "prop-1",
      code: "BDS-0001",
      title: "Nhà phố Quận 7",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
      priceVnd: 7500000000,
      areaSqm: 100,
      unitPricePerSqm: 75000000,
      availabilityStatus: "FOR_SALE",
      verificationStatus: "VERIFIED",
      sourceId: null,
      notes: "",
      location: null,
      customFields: [],
      createdAt: "2026-12-18T00:00:00.000Z",
      updatedAt: "2026-12-18T00:00:00.000Z",
    };

    vi.mocked(propertyApi.listProperties).mockResolvedValue({
      items: [sampleProp],
      pagination: { page: 2, pageSize: 20, total: 25, totalPages: 2 },
    });
    vi.mocked(propertyApi.getPropertyById).mockResolvedValue(sampleProp);
    vi.mocked(propertyApi.listPropertyMedia).mockResolvedValue([]);
    vi.mocked(propertyApi.getPropertyVerification).mockResolvedValue({
      propertyId: "prop-1",
      verificationStatus: "VERIFIED",
      summary: {
        totalGroups: 6,
        verifiedCount: 6,
        inProgressCount: 0,
        needsReverificationCount: 0,
        unverifiedCount: 0,
        pendingGroups: [],
      },
      groups: [],
    });

    function LocationSpy() {
      const loc = useLocation();
      return (
        <div data-testid="location-spy">
          {loc.pathname}
          {loc.search}
        </div>
      );
    }

    const initialUrl =
      "/properties?keyword=Qu%E1%BA%ADn+7&transactionType=SALE&propertyTypeCode=TOWNHOUSE&minPrice=5000000000&sortBy=priceVnd&sortOrder=asc&page=2";
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[initialUrl]}>
          <LocationSpy />
          <Routes>
            <Route
              path="/properties"
              element={<PropertyListPage onSessionExpired={vi.fn()} />}
            />
            <Route
              path="/properties/:id"
              element={<PropertyDetailPage onSessionExpired={vi.fn()} />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const propLink = await screen.findByText("Nhà phố Quận 7");
    fireEvent.click(propLink);

    expect(await screen.findByText("BDS-0001")).toBeTruthy();
    expect(screen.getByTestId("location-spy").textContent).toBe(
      "/properties/prop-1",
    );

    fireEvent.click(screen.getByRole("button", { name: "Quay lại danh sách" }));

    await waitFor(() => {
      expect(screen.getByTestId("location-spy").textContent).toBe(initialUrl);
    });
    expect(propertyApi.listProperties).toHaveBeenLastCalledWith(
      expect.objectContaining({
        keyword: "Quận 7",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        minPrice: 5000000000,
        sortBy: "priceVnd",
        sortOrder: "asc",
        page: 2,
      }),
    );
  });

  it("rejects external/unsafe returnTo state and falls back to /properties", async () => {
    vi.mocked(propertyApi.getPropertyById).mockResolvedValueOnce({
      id: "prop-1",
      code: "BDS-0001",
      title: "Nhà phố Quận 7",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
      priceVnd: 7500000000,
      areaSqm: 100,
      unitPricePerSqm: 75000000,
      availabilityStatus: "FOR_SALE",
      verificationStatus: "VERIFIED",
      sourceId: null,
      notes: "",
      location: null,
      customFields: [],
      createdAt: "2026-12-18T00:00:00.000Z",
      updatedAt: "2026-12-18T00:00:00.000Z",
    });
    vi.mocked(propertyApi.listPropertyMedia).mockResolvedValueOnce([]);
    vi.mocked(propertyApi.getPropertyVerification).mockResolvedValueOnce({
      propertyId: "prop-1",
      verificationStatus: "VERIFIED",
      summary: {
        totalGroups: 6,
        verifiedCount: 6,
        inProgressCount: 0,
        needsReverificationCount: 0,
        unverifiedCount: 0,
        pendingGroups: [],
      },
      groups: [],
    });

    function LocationSpy() {
      const loc = useLocation();
      return <div data-testid="location-spy">{loc.pathname}</div>;
    }

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter
          initialEntries={[
            {
              pathname: "/properties/prop-1",
              state: { returnTo: "https://evil.example/phish" },
            },
          ]}
        >
          <LocationSpy />
          <Routes>
            <Route
              path="/properties"
              element={<PropertyListPage onSessionExpired={vi.fn()} />}
            />
            <Route
              path="/properties/:id"
              element={<PropertyDetailPage onSessionExpired={vi.fn()} />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await screen.findByText("BDS-0001");
    fireEvent.click(screen.getByRole("button", { name: "Quay lại danh sách" }));

    await waitFor(() => {
      expect(screen.getByTestId("location-spy").textContent).toBe(
        "/properties",
      );
    });
  });
});
