import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PropertyDetailPage } from "../src/modules/property/PropertyDetailPage";
import { PropertyHistoryTab } from "../src/modules/property/PropertyHistoryTab";
import * as propertyApi from "../src/modules/property/property.api";

vi.mock("../src/modules/property/property.api", async () => {
  const actual = await vi.importActual<
    typeof import("../src/modules/property/property.api")
  >("../src/modules/property/property.api");
  return {
    ...actual,
    getPropertyById: vi.fn(),
    listPropertyTypes: vi.fn(),
    listPropertyMedia: vi.fn(),
    getPropertyVerification: vi.fn(),
    listPropertyHistory: vi.fn(),
  };
});

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

describe("PBI-006 Frontend Property History Tab & PROP-002 Integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders loading, empty, error (+retry), and formatted Vietnamese history items", async () => {
    vi.mocked(propertyApi.listPropertyHistory)
      .mockRejectedValueOnce(new Error("Lỗi tải lịch sử"))
      .mockResolvedValueOnce({
        items: [],
        pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
      })
      .mockResolvedValueOnce({
        items: [
          {
            id: "h-1",
            propertyId: "prop-1",
            fieldName: "PriceVnd",
            oldValue: "7800000000",
            newValue: "8200000000",
            changeReason: "Chủ nhà tăng giá",
            changedAt: "2026-12-18T10:00:00.000Z",
          },
          {
            id: "h-2",
            propertyId: "prop-1",
            fieldName: "Notes",
            oldValue: null,
            newValue: "Hẻm xe hơi",
            changeReason: null,
            changedAt: "2026-12-18T09:00:00.000Z",
          },
        ],
        pagination: { page: 1, pageSize: 20, total: 2, totalPages: 1 },
      });

    const { rerender } = renderWithQuery(
      <PropertyHistoryTab propertyId="prop-1" onSessionExpired={vi.fn()} />,
    );

    expect(await screen.findByText("Lỗi tải lịch sử")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));

    expect(await screen.findByText("Chưa có lịch sử thay đổi")).toBeTruthy();

    // Re-mount with a fresh query key/client to load items
    rerender(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <PropertyHistoryTab propertyId="prop-2" onSessionExpired={vi.fn()} />
      </QueryClientProvider>,
    );

    expect(await screen.findByText("Giá (VND)")).toBeTruthy();
    expect(screen.getByText(/7\.800\.000\.000/)).toBeTruthy();
    expect(screen.getByText(/8\.200\.000\.000/)).toBeTruthy();
    expect(screen.getByText("Chủ nhà tăng giá")).toBeTruthy();
    expect(screen.getByText("Chưa có dữ liệu")).toBeTruthy();
  });

  it("integrates Lịch sử thay đổi tab inside PROP-002 PropertyDetailPage", async () => {
    vi.mocked(propertyApi.getPropertyById).mockResolvedValueOnce({
      id: "prop-1",
      code: "BDS-0001",
      title: "Nhà phố Quận 7",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
      priceVnd: 7800000000,
      areaSqm: 100,
      unitPricePerSqm: 78000000,
      availabilityStatus: "FOR_SALE",
      verificationStatus: "UNVERIFIED",
      sourceId: null,
      notes: "",
      location: null,
      customFields: [],
      createdAt: "2026-12-18T00:00:00.000Z",
      updatedAt: "2026-12-18T00:00:00.000Z",
    });
    vi.mocked(propertyApi.listPropertyTypes).mockResolvedValueOnce([]);
    vi.mocked(propertyApi.listPropertyMedia).mockResolvedValueOnce([]);
    vi.mocked(propertyApi.getPropertyVerification).mockResolvedValueOnce({
      propertyId: "prop-1",
      verificationStatus: "UNVERIFIED",
      summary: {
        totalGroups: 6,
        verifiedCount: 0,
        inProgressCount: 0,
        needsReverificationCount: 0,
        unverifiedCount: 6,
        pendingGroups: [...propertyApi.VERIFICATION_GROUPS],
      },
      groups: [],
    });
    vi.mocked(propertyApi.listPropertyHistory).mockResolvedValueOnce({
      items: [
        {
          id: "h-1",
          propertyId: "prop-1",
          fieldName: "AvailabilityStatus",
          oldValue: "NEWLY_COLLECTED",
          newValue: "FOR_SALE",
          changeReason: null,
          changedAt: "2026-12-18T10:00:00.000Z",
        },
      ],
      pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    });

    renderWithQuery(
      <MemoryRouter initialEntries={["/properties/prop-1"]}>
        <Routes>
          <Route
            path="/properties/:id"
            element={<PropertyDetailPage onSessionExpired={vi.fn()} />}
          />
        </Routes>
      </MemoryRouter>,
    );

    const historyTab = await screen.findByRole("tab", {
      name: /Lịch sử thay đổi/i,
    });
    fireEvent.click(historyTab);

    expect(await screen.findByText("Trạng thái khả dụng")).toBeTruthy();
    expect(screen.getByText("Mới thu thập")).toBeTruthy();
    expect(screen.getByText("Đang bán")).toBeTruthy();
  });
});
