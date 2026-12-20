import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../src/App";
import * as authApi from "../src/modules/auth/auth.api";

vi.mock("../src/modules/auth/auth.api", () => ({
  getAuthStatus: vi.fn(),
  setupAccount: vi.fn(),
  loginAccount: vi.fn(),
  logoutAccount: vi.fn(),
  changePassword: vi.fn(),
}));

describe("PBI-001 & PBI-002 Frontend AppShell, Routing & Auth", () => {
  it("renders first-time Vietnamese setup form when not initialized", async () => {
    vi.mocked(authApi.getAuthStatus).mockResolvedValueOnce({
      isInitialized: false,
      authenticated: false,
    });
    render(
      <MemoryRouter>
        <AppRoutes />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Thiết lập tài khoản quản lý")).toBeTruthy();
  });

  it("renders Vietnamese login form when initialized and unauthenticated (even on /properties)", async () => {
    vi.mocked(authApi.getAuthStatus).mockResolvedValueOnce({
      isInitialized: true,
      authenticated: false,
    });
    render(
      <MemoryRouter initialEntries={["/properties"]}>
        <AppRoutes />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Đăng nhập hệ thống")).toBeTruthy();
  });

  it("renders 7 MVP sidebar entries, excludes Future Scope, and navigates with Breadcrumb", async () => {
    vi.mocked(authApi.getAuthStatus).mockResolvedValueOnce({
      isInitialized: true,
      authenticated: true,
      user: { id: "u-1", username: "admin", lastLoginAt: null },
    });

    render(
      <MemoryRouter initialEntries={["/"]}>
        <AppRoutes />
      </MemoryRouter>,
    );

    const nav = await screen.findByRole("navigation", {
      name: "Điều hướng chính",
    });
    const links = nav.querySelectorAll("a");
    expect(links.length).toBe(10);

    expect(screen.queryByText(/Marketing/i)).toBeNull();
    expect(screen.getByText(/Giao dịch \(Deals\)/i)).toBeTruthy();
    expect(screen.getByText(/Tài chính & Hoa hồng/i)).toBeTruthy();
    expect(screen.queryByText(/Tài liệu tập trung/i)).toBeNull();

    // Navigate to Kho BĐS
    fireEvent.click(screen.getByRole("link", { name: "Kho BĐS" }));
    expect(
      await screen.findByRole("heading", { name: "Kho BĐS" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /Thêm bất động sản/i }),
    ).toBeTruthy();

    const breadcrumb = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(breadcrumb.textContent).toContain("Kho BĐS");
  });

  it("opens Global Search with Ctrl+K / Cmd+K and closes with Esc", async () => {
    vi.mocked(authApi.getAuthStatus).mockResolvedValueOnce({
      isInitialized: true,
      authenticated: true,
      user: { id: "u-1", username: "admin", lastLoginAt: null },
    });

    render(
      <MemoryRouter initialEntries={["/"]}>
        <AppRoutes />
      </MemoryRouter>,
    );

    await screen.findByRole("navigation", { name: "Điều hướng chính" });

    // Ctrl+K opens Global Search
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(
      await screen.findByRole("dialog", { name: "Tìm kiếm toàn hệ thống" }),
    ).toBeTruthy();
    expect(screen.getByText("Chưa có dữ liệu tìm kiếm khả dụng")).toBeTruthy();

    // Esc closes
    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: "Tìm kiếm toàn hệ thống" }),
    ).toBeNull();

    // Cmd+K (metaKey) also opens Global Search
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    expect(
      await screen.findByRole("dialog", { name: "Tìm kiếm toàn hệ thống" }),
    ).toBeTruthy();
  });

  it("supports direct URL access to SET-003 (/settings/account) and logout", async () => {
    vi.mocked(authApi.getAuthStatus).mockResolvedValueOnce({
      isInitialized: true,
      authenticated: true,
      user: { id: "u-1", username: "admin", lastLoginAt: null },
    });
    vi.mocked(authApi.logoutAccount).mockResolvedValueOnce({ loggedOut: true });

    render(
      <MemoryRouter initialEntries={["/settings/account"]}>
        <AppRoutes />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(/Tài khoản & Bảo mật \(admin\)/),
    ).toBeTruthy();
    expect(screen.getByText("Đổi mật khẩu tài khoản")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Đăng xuất" }));
    expect(await screen.findByText("Đăng nhập hệ thống")).toBeTruthy();
  });
});
