import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { PageContainer } from "../src/components/layout/PageContainer";
import { PageHeader } from "../src/components/layout/PageHeader";
import { Topbar } from "../src/layouts/Topbar";

describe("Global UI Layout & Alignment System", () => {
  it("renders Topbar with 3-column grid so Global Search stays centered", () => {
    const { container } = render(
      <MemoryRouter initialEntries={["/properties"]}>
        <Topbar
          username="admin"
          onOpenMobileMenu={vi.fn()}
          onOpenGlobalSearch={vi.fn()}
          onLogout={vi.fn()}
        />
      </MemoryRouter>,
    );
    const header = container.querySelector("header");
    expect(header?.className).toContain(
      "lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]",
    );
  });

  it("renders PageContainer and PageHeader with shared axis and actions", () => {
    render(
      <MemoryRouter>
        <PageContainer>
          <PageHeader
            title="Kho Bất động sản"
            description="Quản lý danh sách BĐS"
            actions={<button type="button">Thêm mới</button>}
          />
        </PageContainer>
      </MemoryRouter>,
    );
    expect(screen.getByTestId("page-container").className).toContain(
      "w-full",
    );
    expect(screen.getByText("Kho Bất động sản")).toBeTruthy();
    expect(screen.getByText("Quản lý danh sách BĐS")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Thêm mới" })).toBeTruthy();
  });
});
