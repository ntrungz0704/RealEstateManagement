import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import * as authApi from "../src/modules/auth/auth.api";

vi.mock("../src/modules/auth/auth.api", () => ({
  getAuthStatus: vi.fn(),
  setupAccount: vi.fn(),
  loginAccount: vi.fn(),
  logoutAccount: vi.fn(),
  changePassword: vi.fn(),
}));

describe("PBI-001 Frontend Auth UI", () => {
  it("renders first-time Vietnamese setup form when not initialized", async () => {
    vi.mocked(authApi.getAuthStatus).mockResolvedValueOnce({
      isInitialized: false,
      authenticated: false,
    });
    render(<App />);
    expect(await screen.findByText("Thiết lập tài khoản quản lý")).toBeTruthy();
  });

  it("renders Vietnamese login form when initialized and unauthenticated", async () => {
    vi.mocked(authApi.getAuthStatus).mockResolvedValueOnce({
      isInitialized: true,
      authenticated: false,
    });
    render(<App />);
    expect(await screen.findByText("Đăng nhập hệ thống")).toBeTruthy();
  });

  it("renders authenticated view with logout button when logged in", async () => {
    vi.mocked(authApi.getAuthStatus).mockResolvedValueOnce({
      isInitialized: true,
      authenticated: true,
      user: { id: "u-1", username: "owner", lastLoginAt: null },
    });
    render(<App />);
    expect(await screen.findByText("Xin chào, owner")).toBeTruthy();
    expect(screen.getByText("Đăng xuất")).toBeTruthy();
  });
});
