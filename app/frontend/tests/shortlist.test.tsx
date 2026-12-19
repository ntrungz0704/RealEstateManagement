import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { PropertyDetailPage } from "../src/modules/property/PropertyDetailPage";
import * as propertyApi from "../src/modules/property/property.api";
import { ShortlistPage } from "../src/modules/shortlist/ShortlistPage";
import * as shortlistApi from "../src/modules/shortlist/shortlistApi";

function renderShortlistPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ShortlistPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("WP-07 Frontend ShortlistPage", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders loading, empty state, and error state with retry", async () => {
    vi.spyOn(shortlistApi, "fetchShortlist")
      .mockRejectedValueOnce(new Error("Network error"))
      .mockResolvedValueOnce([]);

    renderShortlistPage();
    expect(screen.getByTestId("shortlist-loading")).toBeTruthy();

    expect(
      await screen.findByText("Không thể tải danh sách Shortlist."),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));

    expect(
      await screen.findByText("Chưa có bất động sản nào trong Shortlist."),
    ).toBeTruthy();
  });

  it("renders shortlist items, deleted badge, note editing, and remove confirmation", async () => {
    const items: shortlistApi.ShortlistItem[] = [
      {
        id: "s1",
        propertyId: "p1",
        note: "Ghi chú ban đầu",
        createdAt: "2026-12-19T10:00:00.000Z",
        updatedAt: "2026-12-19T10:00:00.000Z",
        propertyCode: "BDS-0001",
        propertyTitle: "Nhà phố Q1",
        transactionType: "SALE",
        propertyTypeCode: "TOWNHOUSE",
        price: 5_000_000_000,
        area: 80,
        availabilityStatus: "AVAILABLE",
        propertyDeleted: true,
        propertyMissing: false,
      },
    ];

    vi.spyOn(shortlistApi, "fetchShortlist").mockResolvedValue(items);
    const updateSpy = vi
      .spyOn(shortlistApi, "updateShortlistNote")
      .mockResolvedValue({ ...items[0]!, note: "Ghi chú mới" });
    const removeSpy = vi
      .spyOn(shortlistApi, "removeFromShortlist")
      .mockResolvedValue({ deleted: true });

    renderShortlistPage();

    expect(await screen.findByText("Nhà phố Q1")).toBeTruthy();
    expect(screen.getByText("BĐS đã xóa")).toBeTruthy();
    expect(screen.getByText("Ghi chú ban đầu")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Sửa ghi chú" }));
    const textarea = screen.getByLabelText("Ghi chú Shortlist");
    fireEvent.change(textarea, { target: { value: "  Ghi chú mới  " } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith("p1", "Ghi chú mới");
    });

    fireEvent.click(screen.getByRole("button", { name: "Gỡ" }));
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận gỡ" }));

    await waitFor(() => {
      expect(removeSpy).toHaveBeenCalledWith("p1");
    });
  });

  it("TP-07-07: PropertyDetailPage supports Add, Remove, 409 handling, soft-deleted disable, and cache sync", async () => {
    const mockProperty = {
      id: "p1",
      code: "BDS-0001",
      title: "Nhà phố Q1",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
      priceVnd: 5_000_000_000,
      areaSqm: 80,
      availabilityStatus: "AVAILABLE",
      verificationStatus: "UNVERIFIED",
      sourceId: null,
      notes: "",
      createdAt: "2026-12-19T10:00:00.000Z",
      updatedAt: "2026-12-19T10:00:00.000Z",
      location: null,
      customFields: [],
    };
    vi.spyOn(propertyApi, "getPropertyById").mockResolvedValue(
      mockProperty as unknown as Awaited<
        ReturnType<typeof propertyApi.getPropertyById>
      >,
    );
    vi.spyOn(propertyApi, "listPropertyTypes").mockResolvedValue([]);
    vi.spyOn(propertyApi, "listPropertyMedia").mockResolvedValue([]);
    vi.spyOn(propertyApi, "getPropertyVerification").mockResolvedValue({
      propertyId: "p1",
      overallStatus: "UNVERIFIED",
      summary: { verifiedCount: 0, totalGroups: 6 },
      groups: [],
    } as unknown as Awaited<
      ReturnType<typeof propertyApi.getPropertyVerification>
    >);

    const shortlistItem: shortlistApi.ShortlistItem = {
      id: "s1",
      propertyId: "p1",
      note: null,
      createdAt: "2026-12-19T10:00:00.000Z",
      updatedAt: "2026-12-19T10:00:00.000Z",
      propertyCode: "BDS-0001",
      propertyTitle: "Nhà phố Q1",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
      price: 5_000_000_000,
      area: 80,
      availabilityStatus: "AVAILABLE",
      propertyDeleted: false,
      propertyMissing: false,
    };

    const fetchSpy = vi
      .spyOn(shortlistApi, "fetchShortlist")
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([shortlistItem])
      .mockResolvedValueOnce([]);
    const addSpy = vi
      .spyOn(shortlistApi, "addToShortlist")
      .mockResolvedValueOnce(shortlistItem)
      .mockRejectedValueOnce(
        new Error("Bất động sản đã nằm trong danh sách Shortlist."),
      );
    const removeSpy = vi
      .spyOn(shortlistApi, "removeFromShortlist")
      .mockResolvedValueOnce({ deleted: true });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/properties/p1"]}>
          <Routes>
            <Route
              path="/properties/:id"
              element={<PropertyDetailPage onSessionExpired={() => {}} />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const addBtn = await screen.findByRole("button", {
      name: "Thêm vào Shortlist",
    });
    fireEvent.click(addBtn);

    await waitFor(() => {
      expect(addSpy).toHaveBeenCalledWith("p1");
    });
    const savedBtn = await screen.findByRole("button", {
      name: "Đã lưu Shortlist",
    });

    fireEvent.click(savedBtn);
    await waitFor(() => {
      expect(removeSpy).toHaveBeenCalledWith("p1");
    });
    await screen.findByRole("button", { name: "Thêm vào Shortlist" });

    // Duplicate 409 error feedback + cache resync
    fireEvent.click(
      screen.getByRole("button", { name: "Thêm vào Shortlist" }),
    );
    expect(
      await screen.findByText("Bất động sản đã nằm trong danh sách Shortlist."),
    ).toBeTruthy();
    expect(fetchSpy.mock.calls.length).toBeGreaterThanOrEqual(3);
  });

  it("TP-07-07: disables Add to Shortlist when Property is soft-deleted", async () => {
    vi.spyOn(propertyApi, "getPropertyById").mockResolvedValue({
      id: "p_del",
      code: "BDS-0002",
      title: "Nhà đã xóa",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
      priceVnd: 2_000_000_000,
      areaSqm: 50,
      availabilityStatus: "AVAILABLE",
      verificationStatus: "UNVERIFIED",
      sourceId: null,
      notes: "",
      createdAt: "2026-12-19T10:00:00.000Z",
      updatedAt: "2026-12-19T10:00:00.000Z",
      deletedAt: "2026-12-19T11:00:00.000Z",
      location: null,
      customFields: [],
    } as unknown as Awaited<ReturnType<typeof propertyApi.getPropertyById>>);
    vi.spyOn(propertyApi, "listPropertyTypes").mockResolvedValue([]);
    vi.spyOn(propertyApi, "listPropertyMedia").mockResolvedValue([]);
    vi.spyOn(propertyApi, "getPropertyVerification").mockResolvedValue({
      propertyId: "p_del",
      overallStatus: "UNVERIFIED",
      summary: { verifiedCount: 0, totalGroups: 6 },
      groups: [],
    } as unknown as Awaited<
      ReturnType<typeof propertyApi.getPropertyVerification>
    >);
    vi.spyOn(shortlistApi, "fetchShortlist").mockResolvedValue([]);
    const addSpy = vi.spyOn(shortlistApi, "addToShortlist");

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/properties/p_del"]}>
          <Routes>
            <Route
              path="/properties/:id"
              element={<PropertyDetailPage onSessionExpired={() => {}} />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const addBtn = (await screen.findByRole("button", {
      name: "Thêm vào Shortlist",
    })) as HTMLButtonElement;
    expect(addBtn.disabled).toBe(true);
    fireEvent.click(addBtn);
    expect(addSpy).not.toHaveBeenCalled();
  });
});