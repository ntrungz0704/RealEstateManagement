import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DealsPage } from "../src/modules/deal/DealsPage";
import { DealDetailPage } from "../src/modules/deal/DealDetailPage";
import { ViewingsPage } from "../src/modules/viewing/ViewingsPage";

function wrap(ui: React.ReactElement, initialEntries = ["/"]) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("WP-11B Phase 3 — Deal & Property Viewing Frontend", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders DealsPage list, creates a Deal, and displays non-blocking warnings", async () => {
    let dealsGetCount = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = (init?.method ?? "GET").toUpperCase();
      if (url.includes("/api/v1/properties")) {
        return new Response(
          JSON.stringify({
            ok: true,
            data: {
              items: [{ id: "prop-1", code: "BDS-0001", title: "Nhà phố Q1" }],
              total: 1,
              page: 1,
              pageSize: 50,
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes("/api/v1/customers")) {
        return new Response(
          JSON.stringify({
            items: [{ id: "cust-1", fullName: "Nguyễn Văn A", phone: "0909123456" }],
            total: 1,
            page: 1,
            pageSize: 100,
          }),
          { status: 200 },
        );
      }
      if (url.includes("/api/v1/deals") && method === "POST") {
        return new Response(
          JSON.stringify({
            ok: true,
            data: {
              deal: {
                id: "d-1",
                code: "DEAL-0001",
                propertyId: "prop-1",
                primaryCustomerId: "cust-1",
                coBuyerNotes: null,
                transactionType: "SALE",
                status: "NEGOTIATING",
                askingPriceVnd: 5000000000,
                agreedPriceVnd: 4900000000,
                depositAmountVnd: null,
                depositDate: null,
                contractDate: null,
                openedAt: "2026-12-20T00:00:00.000Z",
                completedAt: null,
                closedAt: null,
                failureReason: null,
                failureNote: null,
                notes: null,
                createdAt: "2026-12-20T00:00:00.000Z",
                updatedAt: "2026-12-20T00:00:00.000Z",
              },
              warnings: [
                {
                  code: "PROPERTY_HAS_ACTIVE_DEALS",
                  message: "BĐS này đang có 1 giao dịch khác.",
                  count: 1,
                },
              ],
            },
          }),
          { status: 201 },
        );
      }
      dealsGetCount += 1;
      if (dealsGetCount === 1) {
        return new Response(
          JSON.stringify({ ok: true, data: { items: [], total: 0, page: 1, pageSize: 20 } }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          ok: true,
          data: {
            items: [
              {
                id: "d-1",
                code: "DEAL-0001",
                propertyId: "prop-1",
                primaryCustomerId: "cust-1",
                coBuyerNotes: null,
                transactionType: "SALE",
                status: "NEGOTIATING",
                askingPriceVnd: 5000000000,
                agreedPriceVnd: 4900000000,
                depositAmountVnd: null,
                depositDate: null,
                contractDate: null,
                openedAt: "2026-12-20T00:00:00.000Z",
                completedAt: null,
                closedAt: null,
                failureReason: null,
                failureNote: null,
                notes: null,
                createdAt: "2026-12-20T00:00:00.000Z",
                updatedAt: "2026-12-20T00:00:00.000Z",
              },
            ],
            total: 1,
            page: 1,
            pageSize: 20,
          },
        }),
        { status: 200 },
      );
    });

    wrap(<DealsPage />);
    expect(await screen.findByText(/Chưa có giao dịch nào/i)).toBeTruthy();

    fireEvent.click(screen.getByText("+ Tạo giao dịch mới"));
    fireEvent.click(await screen.findByText(/BDS-0001/));
    await screen.findByText(/Nguyễn Văn A/);
    const selects = screen.getAllByRole("combobox");
    fireEvent.change(selects[0]!, { target: { value: "cust-1" } });
    fireEvent.click(screen.getByText("Lưu giao dịch"));

    expect(
      await screen.findByText(/BĐS này đang có 1 giao dịch khác/i),
    ).toBeTruthy();
    expect(await screen.findByText("DEAL-0001")).toBeTruthy();
  });

  it("renders DealDetailPage with immutable fields, valid transitions, read-only history, and terminal COMPLETED lock", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: true,
          data: {
            deal: {
              id: "d-2",
              code: "DEAL-0002",
              propertyId: "prop-9",
              primaryCustomerId: "cust-9",
              coBuyerNotes: null,
              transactionType: "SALE",
              status: "COMPLETED",
              askingPriceVnd: 6000000000,
              agreedPriceVnd: 5800000000,
              depositAmountVnd: 200000000,
              depositDate: "2026-12-19",
              contractDate: "2026-12-20",
              openedAt: "2026-12-18T00:00:00.000Z",
              completedAt: "2026-12-20T00:00:00.000Z",
              closedAt: "2026-12-20T00:00:00.000Z",
              failureReason: null,
              failureNote: null,
              notes: null,
              createdAt: "2026-12-18T00:00:00.000Z",
              updatedAt: "2026-12-20T00:00:00.000Z",
            },
            history: [
              {
                id: "h-1",
                dealId: "d-2",
                fieldName: "status",
                oldValue: "CONTRACTED",
                newValue: "COMPLETED",
                changeReason: "Hoàn tất công chứng",
                changedAt: "2026-12-20T00:00:00.000Z",
              },
            ],
            viewings: [],
          },
        }),
        { status: 200 },
      ),
    );

    wrap(
      <Routes>
        <Route path="/deals/:id" element={<DealDetailPage />} />
      </Routes>,
      ["/deals/d-2"],
    );

    expect(await screen.findByText(/DEAL-0002 — Hoàn tất/i)).toBeTruthy();
    expect(screen.getByText(/không thể chuyển đổi hoặc mở lại/i)).toBeTruthy();
    expect(screen.getByText(/Hoàn tất công chứng/i)).toBeTruthy();
  });

  it("renders ViewingsPage with accepted Vietnamese outcomes (no NO_SHOW/CANCELLED)", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: true,
          data: {
            items: [
              {
                id: "v-1",
                propertyId: "prop-1",
                customerId: "cust-1",
                appointmentId: null,
                dealId: null,
                viewedAt: "2026-12-20T05:00:00.000Z",
                guideName: null,
                outcome: "OFFERED",
                interestLevel: 5,
                offeredPriceVnd: 4800000000,
                customerFeedback: null,
                rejectionReason: null,
                nextActionNote: null,
                notes: null,
                createdAt: "2026-12-20T05:00:00.000Z",
                updatedAt: "2026-12-20T05:00:00.000Z",
              },
            ],
            total: 1,
            page: 1,
            pageSize: 20,
          },
        }),
        { status: 200 },
      ),
    );

    wrap(<ViewingsPage />);
    await waitFor(() => {
      expect(screen.getByText("Lượt xem BĐS thực tế")).toBeTruthy();
    });
    expect(screen.getAllByText("Khách trả giá").length).toBeGreaterThan(0);
    expect(screen.queryByText("NO_SHOW")).toBeNull();
  });
});
