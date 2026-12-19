import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DashboardPage } from "../src/modules/dashboard/DashboardPage";

describe("WP-06 Frontend DashboardPage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders loading, 4 KPI cards, sections, and isolates sectionErrors without blanking page", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        return new Response(
          JSON.stringify({
            kpis: {
              activeProperties: 12,
              activeCustomers: 5,
              todayAppointments: 2,
              overdueTasks: 1,
            },
            propertyByAvailability: [{ status: "AVAILABLE", count: 10 }],
            upcomingAppointments: [
              {
                id: "a1",
                customerId: "c1",
                customerName: "Nguyễn Văn A",
                customerDeleted: false,
                propertyId: "p1",
                propertyCode: "BDS-0001",
                propertyTitle: "Nhà phố",
                propertyDeleted: false,
                scheduledAt: "2026-12-19T09:00:00.000Z",
                status: "SCHEDULED",
              },
            ],
            attentionTasks: [
              {
                id: "t1",
                customerId: "c1",
                customerName: "Nguyễn Văn A",
                customerDeleted: false,
                title: "Gọi xác nhận",
                dueAt: "2026-12-18T09:00:00.000Z",
                priority: "HIGH",
                isOverdue: true,
              },
            ],
            recentInteractions: [],
            sectionErrors: {
              recentInteractions: "Lỗi tải tương tác.",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(screen.getByText("Đang tải tổng quan hệ thống...")).toBeDefined();

    await waitFor(() => {
      expect(screen.getByText("12")).toBeDefined();
    });
    expect(screen.getByText("5")).toBeDefined();
    expect(screen.getByText("2")).toBeDefined();
    expect(screen.getByText("1")).toBeDefined();
    expect(screen.getByText("Gọi xác nhận")).toBeDefined();
    expect(screen.getByText("Quá hạn")).toBeDefined();
    expect(screen.getByText("Lỗi tải tương tác.")).toBeDefined();
  });

  it("renders error state and retries on click", async () => {
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        calls++;
        if (calls === 1) {
          return new Response(
            JSON.stringify({ error: { message: "Lỗi kết nối" } }),
            { status: 500, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({
            kpis: {
              activeProperties: 0,
              activeCustomers: 0,
              todayAppointments: 0,
              overdueTasks: 0,
            },
            propertyByAvailability: [],
            upcomingAppointments: [],
            attentionTasks: [],
            recentInteractions: [],
            sectionErrors: {},
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }),
    );

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Lỗi kết nối")).toBeDefined();
    });
    fireEvent.click(screen.getByText("Thử lại"));
    await waitFor(() => {
      expect(screen.getByText("Không có lịch hẹn sắp tới.")).toBeDefined();
    });
  });
});
