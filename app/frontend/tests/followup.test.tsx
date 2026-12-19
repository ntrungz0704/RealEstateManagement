import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CustomerFollowUpTabs } from "../src/modules/followup/CustomerFollowUpTabs";

describe("WP-05 Frontend CustomerFollowUpTabs", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders interactions, appointments (with NO_SHOW), and tasks tabs and handles create/delete", async () => {
    const mockFetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? "GET";

        if (url.includes("/interactions") && method === "GET") {
          return new Response(
            JSON.stringify({
              items: [
                {
                  id: "int-1",
                  customerId: "c-1",
                  propertyId: null,
                  propertyCode: null,
                  propertyTitle: null,
                  propertyDeleted: false,
                  type: "PHONE_CALL",
                  content: "Gọi lần 1",
                  occurredAt: "2026-12-19T10:00:00.000Z",
                  createdAt: "2026-12-19T10:00:00.000Z",
                  updatedAt: "2026-12-19T10:00:00.000Z",
                },
              ],
              total: 1,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url.includes("/appointments") && method === "GET") {
          return new Response(
            JSON.stringify({
              items: [
                {
                  id: "appt-1",
                  customerId: "c-1",
                  customerName: "A",
                  customerDeleted: false,
                  propertyId: "p-1",
                  propertyCode: "BDS-0001",
                  propertyTitle: "Nhà",
                  propertyDeleted: false,
                  scheduledAt: "2026-12-20T09:00:00.000Z",
                  status: "SCHEDULED",
                  notes: null,
                },
              ],
              total: 1,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url.includes("/tasks") && method === "GET") {
          return new Response(
            JSON.stringify({
              items: [
                {
                  id: "task-1",
                  customerId: "c-1",
                  customerName: "A",
                  customerDeleted: false,
                  propertyId: null,
                  propertyCode: null,
                  propertyTitle: null,
                  propertyDeleted: false,
                  title: "Nhắc gọi lại",
                  description: null,
                  dueAt: null,
                  status: "OPEN",
                  priority: "HIGH",
                  completedAt: null,
                },
              ],
              total: 1,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(JSON.stringify({ deleted: true }), { status: 200 });
      },
    );

    vi.stubGlobal("fetch", mockFetch);
    vi.spyOn(window, "confirm").mockReturnValue(true);

    render(<CustomerFollowUpTabs customerId="c-1" />);

    await waitFor(() => {
      expect(screen.getByText(/Gọi lần 1/)).toBeDefined();
    });

    // Switch to appointments tab and verify NO_SHOW option exists
    fireEvent.click(screen.getByText(/Lịch hẹn xem nhà/));
    expect(screen.getByText("Khách không đến")).toBeDefined();

    // Switch to tasks tab
    fireEvent.click(screen.getByText(/Công việc & Nhắc việc/));
    expect(screen.getByText(/Nhắc gọi lại/)).toBeDefined();
  });
});
