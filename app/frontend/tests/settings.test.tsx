import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SettingsPage } from "../src/modules/backup/SettingsPage";
import * as backupApi from "../src/modules/backup/backupApi";

function renderSettingsPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("WP-09 Frontend SettingsPage", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders loading, error with retry, and empty state", async () => {
    vi.spyOn(backupApi, "fetchRecoveryStatus").mockResolvedValue({
      status: "IDLE",
    });
    vi.spyOn(backupApi, "fetchBackups")
      .mockRejectedValueOnce(new Error("Network error"))
      .mockResolvedValueOnce([]);

    renderSettingsPage();
    expect(screen.getByTestId("backups-loading")).toBeTruthy();
    expect(
      await screen.findByText("Không thể tải danh sách bản sao lưu."),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText("Chưa có bản sao lưu nào.")).toBeTruthy();
  });

  it("creates manual backup and handles restore confirmation with restartRequired banner", async () => {
    const sample: backupApi.BackupSummary = {
      id: "backup-2026-12-19",
      createdAt: "2026-12-19T12:00:00.000Z",
      schemaVersion: "1",
      generationId: "gen-1",
      kind: "MANUAL",
      validationStatus: "VALID",
      sizeBytes: 2048,
    };
    vi.spyOn(backupApi, "fetchRecoveryStatus").mockResolvedValue({
      status: "IDLE",
    });
    vi.spyOn(backupApi, "fetchBackups").mockResolvedValue([sample]);
    const createSpy = vi
      .spyOn(backupApi, "createManualBackup")
      .mockResolvedValue(sample);
    const restoreSpy = vi
      .spyOn(backupApi, "prepareBackupRestore")
      .mockResolvedValue({
        prepared: true,
        restartRequired: true,
        message: "Đã chuẩn bị khôi phục dữ liệu.",
      });

    renderSettingsPage();
    expect(await screen.findByText("backup-2026-12-19")).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: "Tạo bản sao lưu ngay" }),
    );
    await waitFor(() => expect(createSpy).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: "Khôi phục" }));
    expect(
      screen.getByRole("dialog", { name: "Xác nhận khôi phục dữ liệu" }),
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Xác nhận khôi phục" }),
    );

    await waitFor(() =>
      expect(restoreSpy).toHaveBeenCalledWith("backup-2026-12-19"),
    );
    expect(
      await screen.findByText(
        "Đã chuẩn bị khôi phục — Cần khởi động lại ứng dụng",
      ),
    ).toBeTruthy();
  });
});