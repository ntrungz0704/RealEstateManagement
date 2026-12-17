import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../src/App";
import * as authApi from "../src/modules/auth/auth.api";
import * as sourceApi from "../src/modules/source/source.api";

vi.mock("../src/modules/auth/auth.api", () => ({
  getAuthStatus: vi.fn(),
  setupAccount: vi.fn(),
  loginAccount: vi.fn(),
  logoutAccount: vi.fn(),
  changePassword: vi.fn(),
}));

vi.mock("../src/modules/source/source.api", async (importOriginal) => {
  const actual = await importOriginal<typeof sourceApi>();
  return {
    ...actual,
    listSources: vi.fn(),
    getSourceById: vi.fn(),
    createSource: vi.fn(),
    updateSource: vi.fn(),
    deleteSource: vi.fn(),
  };
});

describe("PBI-003 Source Profile CRUD & SRC-002 Detail Page Frontend", () => {
  const sampleSource: sourceApi.PropertySource = {
    id: "src-1",
    name: "Môi giới Anh Tuấn",
    sourceType: "BROKER",
    trustScore: 4,
    isActive: true,
    notes: "Khu vực Q7",
    createdAt: "2026-12-17T00:00:00.000Z",
    updatedAt: "2026-12-17T00:00:00.000Z",
    deletedAt: null,
  };

  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.mocked(authApi.getAuthStatus).mockResolvedValue({
      isInitialized: true,
      authenticated: true,
      user: { id: "u-1", username: "admin", lastLoginAt: null },
    });
  });

  it("navigates to Nguồn hàng, shows empty state and API error state", async () => {
    vi.mocked(sourceApi.listSources).mockResolvedValueOnce([]);

    render(
      <MemoryRouter initialEntries={["/"]}>
        <AppRoutes />
      </MemoryRouter>,
    );

    const sourcesLink = await screen.findByRole("link", { name: "Nguồn hàng" });
    fireEvent.click(sourcesLink);

    expect(await screen.findByText("Chưa có nguồn hàng nào")).toBeTruthy();

    cleanup();
    vi.mocked(sourceApi.listSources).mockRejectedValueOnce(
      new Error("Lỗi kết nối DB"),
    );
    render(
      <MemoryRouter initialEntries={["/sources"]}>
        <AppRoutes />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Lỗi kết nối DB")).toBeTruthy();
  });

  it("validates create form, preserves input on duplicate-name error, creates, edits, and soft-deletes", async () => {
    vi.mocked(sourceApi.listSources)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([sampleSource])
      .mockResolvedValueOnce([{ ...sampleSource, trustScore: 5 }])
      .mockResolvedValueOnce([]);

    vi.mocked(sourceApi.createSource)
      .mockRejectedValueOnce(
        new Error("Tên nguồn hàng đã tồn tại. Vui lòng chọn tên khác."),
      )
      .mockResolvedValueOnce(sampleSource);
    vi.mocked(sourceApi.updateSource).mockResolvedValueOnce({
      ...sampleSource,
      trustScore: 5,
    });
    vi.mocked(sourceApi.deleteSource).mockResolvedValueOnce({
      id: "src-1",
      deletedAt: "2026-12-17T01:00:00.000Z",
    });

    render(
      <MemoryRouter initialEntries={["/sources"]}>
        <AppRoutes />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Chưa có nguồn hàng nào")).toBeTruthy();

    // Open create drawer & test empty validation
    fireEvent.click(screen.getByRole("button", { name: "Thêm nguồn hàng" }));
    const createDialog = await screen.findByRole("dialog", {
      name: "Thêm nguồn hàng mới",
    });
    const createForm = createDialog.querySelector("form")!;
    fireEvent.submit(createForm);
    expect(
      await screen.findByText("Tên nguồn hàng không được để trống."),
    ).toBeTruthy();

    // Submit duplicate name -> shows error AND preserves input
    const nameInput = screen.getByLabelText(
      /Tên nguồn hàng/,
    ) as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: "Môi giới Anh Tuấn" } });
    fireEvent.submit(createForm);
    expect(
      await screen.findByText(
        "Tên nguồn hàng đã tồn tại. Vui lòng chọn tên khác.",
      ),
    ).toBeTruthy();
    expect(nameInput.value).toBe("Môi giới Anh Tuấn");

    // Submit again -> succeeds
    fireEvent.submit(createForm);
    expect(
      await screen.findByText("Đã tạo Source Profile mới thành công."),
    ).toBeTruthy();
    expect(await screen.findByText("Môi giới Anh Tuấn")).toBeTruthy();

    // Edit
    fireEvent.click(
      screen.getByRole("button", { name: "Chỉnh sửa Môi giới Anh Tuấn" }),
    );
    const editDialog = await screen.findByRole("dialog", {
      name: "Chỉnh sửa nguồn hàng",
    });
    fireEvent.change(screen.getByLabelText(/Độ tin cậy/), {
      target: { value: "5" },
    });
    fireEvent.submit(editDialog.querySelector("form")!);
    expect(
      await screen.findByText("Đã cập nhật Source Profile thành công."),
    ).toBeTruthy();

    // Delete with confirmation
    fireEvent.click(
      screen.getByRole("button", { name: "Xóa Môi giới Anh Tuấn" }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Xác nhận xóa nguồn hàng" }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận xóa" }));

    await waitFor(() => {
      expect(
        screen.getByText("Đã lưu trữ (xóa mềm) Source Profile thành công."),
      ).toBeTruthy();
    });
    expect(await screen.findByText("Chưa có nguồn hàng nào")).toBeTruthy();
  });

  it("navigates from SRC-001 to dedicated SRC-002 Detail Page and renders dependent placeholders", async () => {
    vi.mocked(sourceApi.listSources).mockResolvedValueOnce([sampleSource]);
    vi.mocked(sourceApi.getSourceById).mockResolvedValueOnce(sampleSource);

    render(
      <MemoryRouter initialEntries={["/sources"]}>
        <AppRoutes />
      </MemoryRouter>,
    );

    const viewBtn = await screen.findByRole("button", {
      name: "Xem chi tiết Môi giới Anh Tuấn",
    });
    fireEvent.click(viewBtn);

    expect(await screen.findByText("SRC-002")).toBeTruthy();
    expect(await screen.findByText("BĐS thuộc nguồn này")).toBeTruthy();
    expect(
      screen.getByText("Lịch sử thu thập (CrawlJob History)"),
    ).toBeTruthy();
    expect(sourceApi.getSourceById).toHaveBeenCalledWith("src-1");

    const breadcrumb = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(breadcrumb.textContent).toContain("Nguồn hàng");
    expect(breadcrumb.textContent).toContain("Chi tiết nguồn hàng");
  });

  it("handles SRC-002 not-found, API error, and 401 session-expired states", async () => {
    // 1. Not found
    vi.mocked(sourceApi.getSourceById).mockRejectedValueOnce(
      new Error("Không tìm thấy hồ sơ nguồn hàng."),
    );
    render(
      <MemoryRouter initialEntries={["/sources/missing-id"]}>
        <AppRoutes />
      </MemoryRouter>,
    );
    expect(
      await screen.findByText("Không tìm thấy Source Profile"),
    ).toBeTruthy();

    // 2. API error
    cleanup();
    vi.mocked(sourceApi.getSourceById).mockRejectedValueOnce(
      new Error("Lỗi máy chủ nội bộ"),
    );
    render(
      <MemoryRouter initialEntries={["/sources/src-1"]}>
        <AppRoutes />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Lỗi máy chủ nội bộ")).toBeTruthy();

    // 3. 401 Unauthorized -> redirects to login
    cleanup();
    vi.mocked(sourceApi.getSourceById).mockRejectedValueOnce(
      new Error("UNAUTHORIZED"),
    );
    render(
      <MemoryRouter initialEntries={["/sources/src-1"]}>
        <AppRoutes />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Đăng nhập hệ thống")).toBeTruthy();
  });
});
