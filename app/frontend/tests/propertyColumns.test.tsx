import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import {
  PropertyListPage,
  COLUMNS_STORAGE_KEY,
  COLUMNS_STORAGE_VERSION,
  DEFAULT_VISIBLE_COLUMNS,
  loadSavedColumns,
} from "../src/modules/property/PropertyListPage";

vi.mock("../src/modules/property/property.api", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("../src/modules/property/property.api")
    >();
  return {
    ...actual,
    listProperties: vi.fn().mockResolvedValue({
      items: [
        {
          id: "prop-1",
          code: "BDS-0001",
          title: "Nhà phố Cộng Hòa 5x20",
          transactionType: "SALE",
          propertyTypeCode: "TOWNHOUSE",
          priceVnd: 8500000000,
          areaSqm: 100,
          unitPricePerSqm: 85000000,
          availabilityStatus: "AVAILABLE",
          verificationStatus: "VERIFIED",
          sourceId: "src-1",
          location: {
            fullAddress: "123 Cộng Hòa",
            street: "Cộng Hòa",
            ward: "Phường 12",
            district: "Tân Bình",
            province: "TP. Hồ Chí Minh",
          },
          customFields: [
            { fieldKey: "owner_manager_info", fieldValue: "Anh Minh 0901234567" },
          ],
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-02T00:00:00.000Z",
        },
      ],
      pagination: {
        total: 1,
        page: 1,
        pageSize: 12,
        totalPages: 1,
      },
    }),
    listPropertyTypes: vi.fn().mockResolvedValue([
      { code: "TOWNHOUSE", displayName: "Nhà phố" },
    ]),
  };
});

vi.mock("../src/modules/source/source.api", () => ({
  listSources: vi.fn().mockResolvedValue([{ id: "src-1", name: "Thiên Khôi" }]),
}));

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/properties"]}>
        <PropertyListPage onSessionExpired={vi.fn()} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) as string) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe("PropertyListPage Column UX Overhaul", () => {
  beforeEach(() => {
    Object.defineProperty(window, "localStorage", {
      value: createMemoryStorage(),
      writable: true,
      configurable: true,
    });
  });

  it("renders exactly 9 default columns (8 data + sticky Thao tác) and hides 4 optional columns", async () => {
    renderPage();
    await waitFor(() => {
      expect(screen.getByText("BDS-0001")).toBeTruthy();
    });

    const headers = screen.getAllByRole("columnheader").map((th) => th.textContent?.trim());
    expect(headers).toEqual([
      "Mã",
      "Tiêu đề / Địa chỉ",
      "Giá chào",
      "Giá / m²",
      "Diện tích",
      "Phường / Xã",
      "Đầu chủ / Zalo",
      "Khả dụng",
      "Thao tác",
    ]);

    expect(headers).not.toContain("Tỉnh / TP");
    expect(headers).not.toContain("Nguồn & Xác minh");
    expect(headers).not.toContain("Giao dịch");
    expect(headers).not.toContain("Loại hình");
    expect(headers).not.toContain("Quy hoạch");
    expect(headers).not.toContain("Maps & Nguồn gốc");
    expect(headers).not.toContain("Đăng tin");
  });

  it("locks required columns (code, title) so they cannot be hidden", async () => {
    renderPage();
    await waitFor(() => {
      expect(screen.getByText("BDS-0001")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /Cột \(8\/12\)/i }));

    const codeCheckbox = screen.getByLabelText(/Mã BĐS/i) as HTMLInputElement;
    const titleCheckbox = screen.getByLabelText(/Tiêu đề \/ Địa chỉ/i) as HTMLInputElement;
    expect(codeCheckbox.disabled).toBe(true);
    expect(titleCheckbox.disabled).toBe(true);
    expect(codeCheckbox.checked).toBe(true);
    expect(titleCheckbox.checked).toBe(true);
  });

  it("toggles optional columns, persists versioned v2 payload in localStorage, and restores after remount", async () => {
    const { unmount } = renderPage();
    await waitFor(() => {
      expect(screen.getByText("BDS-0001")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /Cột \(8\/12\)/i }));
    fireEvent.click(screen.getByLabelText(/Tỉnh \/ TP/i));
    fireEvent.click(screen.getByLabelText(/Nguồn & Xác minh/i));

    const headers = screen.getAllByRole("columnheader").map((th) => th.textContent?.trim());
    expect(headers).toContain("Tỉnh / TP");
    expect(headers).toContain("Nguồn & Xác minh");

    const raw = window.localStorage.getItem(COLUMNS_STORAGE_KEY);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw as string);
    expect(parsed.version).toBe(COLUMNS_STORAGE_VERSION);
    expect(parsed.columns.province).toBe(true);
    expect(parsed.columns.source).toBe(true);
    expect(parsed.columns.code).toBe(true);
    expect(parsed.columns.title).toBe(true);

    // Remount and verify persistence
    unmount();
    renderPage();
    await waitFor(() => {
      expect(screen.getByText("BDS-0001")).toBeTruthy();
    });
    const remountHeaders = screen.getAllByRole("columnheader").map((th) => th.textContent?.trim());
    expect(remountHeaders).toContain("Tỉnh / TP");
    expect(remountHeaders).toContain("Nguồn & Xác minh");
  });

  it("resets columns to default and updates localStorage on Khôi phục mặc định", async () => {
    renderPage();
    await waitFor(() => {
      expect(screen.getByText("BDS-0001")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /Cột \(8\/12\)/i }));
    fireEvent.click(screen.getByLabelText(/Tỉnh \/ TP/i));
    expect(screen.getAllByRole("columnheader").length).toBe(10);

    fireEvent.click(screen.getByRole("button", { name: /Khôi phục mặc định/i }));
    expect(screen.getAllByRole("columnheader").length).toBe(9);

    const parsed = JSON.parse(window.localStorage.getItem(COLUMNS_STORAGE_KEY) as string);
    expect(parsed).toEqual({
      version: COLUMNS_STORAGE_VERSION,
      columns: DEFAULT_VISIBLE_COLUMNS,
    });
  });

  it("loadSavedColumns safely handles corrupt JSON, wrong version, and forced required columns", () => {
    window.localStorage.setItem(COLUMNS_STORAGE_KEY, "{not valid json");
    expect(loadSavedColumns()).toEqual(DEFAULT_VISIBLE_COLUMNS);

    window.localStorage.setItem(
      COLUMNS_STORAGE_KEY,
      JSON.stringify({ version: 1, columns: { province: true } }),
    );
    expect(loadSavedColumns()).toEqual(DEFAULT_VISIBLE_COLUMNS);

    window.localStorage.setItem(
      COLUMNS_STORAGE_KEY,
      JSON.stringify({
        version: COLUMNS_STORAGE_VERSION,
        columns: { code: false, title: false, province: true },
      }),
    );
    const loaded = loadSavedColumns();
    expect(loaded.code).toBe(true);
    expect(loaded.title).toBe(true);
    expect(loaded.province).toBe(true);
  });
});
