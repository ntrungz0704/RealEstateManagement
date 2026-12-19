import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi, beforeEach } from "vitest";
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
});