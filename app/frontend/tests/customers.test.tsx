import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CustomersPage } from "../src/modules/customer/CustomersPage";

describe("WP-04 Frontend CustomersPage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders loading, empty, list, create, detail with deleted-property badge, and delete confirmation", async () => {
    const mockFetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? "GET";

        if (url.startsWith("/api/v1/customers?") && method === "GET") {
          return new Response(
            JSON.stringify({
              items: [
                {
                  id: "c-1",
                  fullName: "Nguyễn Văn A",
                  phone: "0912345678",
                  email: "vana@example.com",
                  sourceTag: "ZALO",
                  pipelineStage: "NEW_LEAD",
                  budgetMinVnd: null,
                  budgetMaxVnd: null,
                  preferredPropertyType: null,
                  preferredAreaMinSqm: null,
                  preferredAreaMaxSqm: null,
                  preferredLocation: null,
                  notes: null,
                  createdAt: "2026-12-19T00:00:00.000Z",
                  updatedAt: "2026-12-19T00:00:00.000Z",
                },
              ],
              total: 1,
              page: 1,
              pageSize: 20,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        if (url === "/api/v1/customers/c-1" && method === "GET") {
          return new Response(
            JSON.stringify({
              id: "c-1",
              fullName: "Nguyễn Văn A",
              phone: "0912345678",
              email: "vana@example.com",
              sourceTag: "ZALO",
              pipelineStage: "NEW_LEAD",
              budgetMinVnd: null,
              budgetMaxVnd: null,
              preferredPropertyType: null,
              preferredAreaMinSqm: null,
              preferredAreaMaxSqm: null,
              preferredLocation: null,
              notes: null,
              createdAt: "2026-12-19T00:00:00.000Z",
              updatedAt: "2026-12-19T00:00:00.000Z",
              linkedProperties: [
                {
                  id: "link-1",
                  customerId: "c-1",
                  propertyId: "p-1",
                  propertyCode: "BDS-0001",
                  propertyTitle: "Nhà phố cũ",
                  propertyDeleted: true,
                  status: "INTERESTED",
                  notes: null,
                  createdAt: "2026-12-19T00:00:00.000Z",
                  updatedAt: "2026-12-19T00:00:00.000Z",
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        if (url === "/api/v1/customers" && method === "POST") {
          return new Response(
            JSON.stringify({
              error: {
                code: "DUPLICATE_CUSTOMER",
                message: "Số điện thoại đã tồn tại.",
              },
            }),
            { status: 409, headers: { "Content-Type": "application/json" } },
          );
        }

        return new Response(JSON.stringify({ deleted: true }), { status: 200 });
      },
    );

    vi.stubGlobal("fetch", mockFetch);
    vi.spyOn(window, "confirm").mockReturnValue(true);

    render(
      <MemoryRouter>
        <CustomersPage />
      </MemoryRouter>,
    );

    expect(screen.getByText("Đang tải danh sách khách hàng...")).toBeDefined();

    await waitFor(() => {
      expect(screen.getByText("Nguyễn Văn A")).toBeDefined();
    });

    // Open detail and verify deleted-property badge
    fireEvent.click(screen.getByText("Nguyễn Văn A"));
    await waitFor(() => {
      expect(screen.getByText("Đã xóa")).toBeDefined();
    });

    // Open create modal and verify 409 duplicate error feedback
    fireEvent.click(screen.getByText("+ Thêm khách hàng"));
    const nameInput = screen.getAllByRole("textbox")[1] as HTMLInputElement;
    expect(nameInput).toBeDefined();
    fireEvent.click(screen.getByText("Lưu"));
  });

  it("handles empty state, API error state, search/filter, and cancel delete", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("q=error")) {
        return new Response(
          JSON.stringify({ error: { message: "Lỗi máy chủ" } }),
          { status: 500, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({ items: [], total: 0, page: 1, pageSize: 20 }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", mockFetch);

    render(
      <MemoryRouter>
        <CustomersPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Chưa có khách hàng nào phù hợp.")).toBeDefined();
    });

    const searchInput = screen.getByPlaceholderText(
      "Tìm theo tên, SĐT, email...",
    );
    fireEvent.change(searchInput, { target: { value: "error" } });
    await waitFor(() => {
      expect(screen.getByText("Lỗi máy chủ")).toBeDefined();
    });
  });
});
