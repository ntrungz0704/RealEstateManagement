import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ImportWizardPage } from "../src/modules/import/ImportWizardPage";

function renderWizard() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <ImportWizardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("PBI-009 Frontend COLL-002 Import Wizard", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("walks through file & source selection, mapping, preview, execution, and result summary", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/v1/sources")) {
        return new Response(
          JSON.stringify({
            ok: true,
            data: {
              items: [
                { id: "src-1", name: "Nguồn Test", sourceType: "BROKER" },
              ],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/api/v1/import/parse")) {
        return new Response(
          JSON.stringify({
            ok: true,
            data: {
              uploadId: "up-1",
              fileName: "bds.csv",
              fileType: "CSV",
              headers: ["Tiêu đề", "Giá"],
              totalRows: 2,
              suggestedMappings: { "Tiêu đề": "title", Giá: "priceVnd" },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/api/v1/import/preview")) {
        return new Response(
          JSON.stringify({
            ok: true,
            data: {
              totalRows: 2,
              validCount: 1,
              invalidCount: 1,
              warningCount: 0,
              rows: [],
              errors: [
                {
                  rowNumber: 3,
                  sourceColumn: "Giá",
                  targetField: "priceVnd",
                  originalValue: "abc",
                  message: "Định dạng giá không hợp lệ",
                },
              ],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/api/v1/import/execute")) {
        return new Response(
          JSON.stringify({
            ok: true,
            data: {
              crawlJobId: "job-1",
              sourceId: "src-1",
              fileName: "bds.csv",
              status: "PARTIAL",
              totalItems: 2,
              successCount: 1,
              autoMergedCount: 0,
              pendingDuplicateCount: 0,
              errorCount: 1,
              errors: [
                {
                  rowNumber: 3,
                  sourceColumn: "Giá",
                  targetField: "priceVnd",
                  originalValue: "abc",
                  message: "Định dạng giá không hợp lệ",
                },
              ],
              createdPropertyIds: ["prop-1"],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({ ok: false }), { status: 404 });
    });

    vi.stubGlobal("fetch", fetchMock);

    renderWizard();

    // Wait for source option
    await waitFor(() => {
      expect(screen.getByText(/Nguồn Test/)).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/Nguồn hàng/), {
      target: { value: "src-1" },
    });

    const file = new File(["Tiêu đề,Giá\nNhà A,5 tỷ"], "bds.csv", {
      type: "text/csv",
    });
    fireEvent.change(screen.getByLabelText(/Tệp Excel/), {
      target: { files: [file] },
    });

    fireEvent.click(
      screen.getByRole("button", { name: /Tiếp tục: Ánh xạ cột/ }),
    );

    await waitFor(() => {
      expect(screen.getByText("bds.csv")).toBeTruthy();
    });

    fireEvent.click(
      screen.getByRole("button", { name: /Xem trước & Kiểm tra/ }),
    );

    await waitFor(() => {
      expect(screen.getByText(/Định dạng giá không hợp lệ/)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /Thực thi Import/ }));

    await waitFor(() => {
      expect(screen.getByText(/Trạng thái: PARTIAL/)).toBeTruthy();
    });

    expect(
      screen.getByRole("button", { name: /Tải xuống báo cáo lỗi/ }),
    ).toBeTruthy();
  });
});
