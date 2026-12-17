import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PropertyDetailPage } from "../src/modules/property/PropertyDetailPage";
import { PropertyVerificationTab } from "../src/modules/property/PropertyVerificationTab";
import * as propertyApi from "../src/modules/property/property.api";

vi.mock("../src/modules/property/property.api", async () => {
  const actual = await vi.importActual<
    typeof import("../src/modules/property/property.api")
  >("../src/modules/property/property.api");
  return {
    ...actual,
    getPropertyById: vi.fn(),
    listPropertyTypes: vi.fn(),
    listPropertyMedia: vi.fn(),
    getPropertyVerification: vi.fn(),
    updatePropertyVerificationGroup: vi.fn(),
    updateOverallPropertyVerification: vi.fn(),
  };
});

function makeVerificationDetail(
  overrides: Partial<propertyApi.PropertyVerificationDetail> = {},
): propertyApi.PropertyVerificationDetail {
  return {
    propertyId: "prop-1",
    verificationStatus: "UNVERIFIED",
    summary: {
      totalGroups: 6,
      verifiedCount: 0,
      inProgressCount: 0,
      needsReverificationCount: 0,
      unverifiedCount: 6,
      pendingGroups: [...propertyApi.VERIFICATION_GROUPS],
    },
    groups: propertyApi.VERIFICATION_GROUPS.map((group, idx) => ({
      id: `v-${idx + 1}`,
      propertyId: "prop-1",
      verificationGroup: group,
      status: "UNVERIFIED",
      note: "",
      verifiedAt: null,
    })),
    ...overrides,
  };
}

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return {
    client,
    ...render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>),
  };
}

describe("PBI-005 Frontend Property Verification Tab & PROP-002 Integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows loading state, renders all 6 groups & 4 status options, and displays persisted API data", async () => {
    let resolveLoad!: (val: propertyApi.PropertyVerificationDetail) => void;
    vi.mocked(propertyApi.getPropertyVerification).mockReturnValueOnce(
      new Promise((r) => {
        resolveLoad = r;
      }),
    );

    renderWithQuery(
      <PropertyVerificationTab
        propertyId="prop-1"
        onSessionExpired={vi.fn()}
      />,
    );

    expect(
      screen.getByText("Đang tải thông tin xác minh bất động sản..."),
    ).toBeTruthy();

    const detail = makeVerificationDetail({
      verificationStatus: "IN_PROGRESS",
      summary: {
        totalGroups: 6,
        verifiedCount: 1,
        inProgressCount: 1,
        needsReverificationCount: 1,
        unverifiedCount: 3,
        pendingGroups: [
          "ADDRESS_LOCATION",
          "PRICE",
          "AREA_FEATURES",
          "IMAGES_CONDITION",
          "OWNER_SOURCE",
        ],
      },
      groups: propertyApi.VERIFICATION_GROUPS.map((group, idx) => {
        if (group === "LEGAL_STATUS") {
          return {
            id: `v-${idx + 1}`,
            propertyId: "prop-1",
            verificationGroup: group,
            status: "VERIFIED",
            note: "Sổ hồng chính chủ",
            verifiedAt: "2026-12-18T10:00:00.000Z",
          };
        }
        if (group === "PRICE") {
          return {
            id: `v-${idx + 1}`,
            propertyId: "prop-1",
            verificationGroup: group,
            status: "IN_PROGRESS",
            note: "Đang check lại chủ nhà",
            verifiedAt: null,
          };
        }
        if (group === "ADDRESS_LOCATION") {
          return {
            id: `v-${idx + 1}`,
            propertyId: "prop-1",
            verificationGroup: group,
            status: "NEEDS_REVERIFICATION",
            note: "Số nhà mới đổi",
            verifiedAt: null,
          };
        }
        return {
          id: `v-${idx + 1}`,
          propertyId: "prop-1",
          verificationGroup: group,
          status: "UNVERIFIED",
          note: "",
          verifiedAt: null,
        };
      }),
    });

    resolveLoad(detail);

    // All 6 Vietnamese group headings appear
    for (const group of propertyApi.VERIFICATION_GROUPS) {
      expect(
        await screen.findByText(propertyApi.VERIFICATION_GROUP_LABELS[group]),
      ).toBeTruthy();
    }

    // All 4 statuses are present in selectors/badges
    const legalSelect = screen.getByLabelText(
      "Trạng thái Pháp lý",
    ) as HTMLSelectElement;
    expect(legalSelect.value).toBe("VERIFIED");
    expect(legalSelect.options).toHaveLength(4);

    const legalNote = screen.getByLabelText(
      "Ghi chú Pháp lý",
    ) as HTMLTextAreaElement;
    expect(legalNote.value).toBe("Sổ hồng chính chủ");
  });

  it("submits group status + note update, prevents duplicate submissions, shows success feedback, and refreshes query cache", async () => {
    const initial = makeVerificationDetail();
    const updated = makeVerificationDetail({
      summary: {
        totalGroups: 6,
        verifiedCount: 1,
        inProgressCount: 0,
        needsReverificationCount: 0,
        unverifiedCount: 5,
        pendingGroups: [
          "ADDRESS_LOCATION",
          "PRICE",
          "AREA_FEATURES",
          "IMAGES_CONDITION",
          "OWNER_SOURCE",
        ],
      },
      groups: initial.groups.map((g) =>
        g.verificationGroup === "LEGAL_STATUS"
          ? {
              ...g,
              status: "VERIFIED",
              note: "Đã kiểm tra công chứng",
              verifiedAt: "2026-12-18T11:00:00.000Z",
            }
          : g,
      ),
    });

    vi.mocked(propertyApi.getPropertyVerification)
      .mockResolvedValueOnce(initial)
      .mockResolvedValueOnce(updated);

    let resolveMutation!: (val: propertyApi.PropertyVerificationDetail) => void;
    vi.mocked(propertyApi.updatePropertyVerificationGroup).mockReturnValueOnce(
      new Promise((r) => {
        resolveMutation = r;
      }),
    );

    renderWithQuery(
      <PropertyVerificationTab
        propertyId="prop-1"
        onSessionExpired={vi.fn()}
      />,
    );

    const select = (await screen.findByLabelText(
      "Trạng thái Pháp lý",
    )) as HTMLSelectElement;
    const note = screen.getByLabelText(
      "Ghi chú Pháp lý",
    ) as HTMLTextAreaElement;

    fireEvent.change(select, { target: { value: "VERIFIED" } });
    fireEvent.change(note, { target: { value: "Đã kiểm tra công chứng" } });

    const groupCard = screen.getByTestId("verification-group-LEGAL_STATUS");
    const saveBtn = groupCard.querySelector("button")!;
    expect(saveBtn.disabled).toBe(false);

    fireEvent.click(saveBtn);
    // Double click while pending must not trigger a second mutation
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(saveBtn.disabled).toBe(true);
      expect(saveBtn.textContent).toContain("Đang lưu");
    });
    expect(propertyApi.updatePropertyVerificationGroup).toHaveBeenCalledTimes(
      1,
    );

    // No premature success message before API resolves
    expect(screen.queryByRole("status")).toBeNull();

    resolveMutation(updated);

    expect(
      await screen.findByText('Đã lưu xác minh nhóm "Pháp lý".'),
    ).toBeTruthy();

    // TanStack Query invalidated and refetched
    await waitFor(() => {
      expect(propertyApi.getPropertyVerification).toHaveBeenCalledTimes(2);
    });
  });

  it("shows API error without losing unsaved user input on failure", async () => {
    const initial = makeVerificationDetail();
    vi.mocked(propertyApi.getPropertyVerification).mockResolvedValueOnce(
      initial,
    );
    vi.mocked(
      propertyApi.updatePropertyVerificationGroup,
    ).mockRejectedValueOnce(new Error("Lỗi kết nối SQLite cục bộ"));

    renderWithQuery(
      <PropertyVerificationTab
        propertyId="prop-1"
        onSessionExpired={vi.fn()}
      />,
    );

    const select = (await screen.findByLabelText(
      "Trạng thái Giá bán / thuê",
    )) as HTMLSelectElement;
    const note = screen.getByLabelText(
      "Ghi chú Giá bán / thuê",
    ) as HTMLTextAreaElement;

    fireEvent.change(select, { target: { value: "NEEDS_REVERIFICATION" } });
    fireEvent.change(note, { target: { value: "Chủ nhà đòi tăng giá" } });

    const groupCard = screen.getByTestId("verification-group-PRICE");
    fireEvent.click(groupCard.querySelector("button")!);

    expect(await screen.findByText("Lỗi kết nối SQLite cục bộ")).toBeTruthy();
    // User input preserved after error
    expect(select.value).toBe("NEEDS_REVERIFICATION");
    expect(note.value).toBe("Chủ nhà đòi tăng giá");
  });

  it("renders empty/missing verification data safely and supports retry on load error", async () => {
    vi.mocked(propertyApi.getPropertyVerification)
      .mockRejectedValueOnce(new Error("Không thể tải dữ liệu"))
      .mockResolvedValueOnce(makeVerificationDetail({ groups: [] }));

    renderWithQuery(
      <PropertyVerificationTab
        propertyId="prop-1"
        onSessionExpired={vi.fn()}
      />,
    );

    expect(await screen.findByText("Không thể tải dữ liệu")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));

    expect(
      await screen.findByText(
        "Chưa có dữ liệu các nhóm xác minh cho bất động sản này.",
      ),
    ).toBeTruthy();
  });

  it("integrates Xác minh tab inside PROP-002 PropertyDetailPage", async () => {
    vi.mocked(propertyApi.getPropertyById).mockResolvedValueOnce({
      id: "prop-1",
      code: "BDS-0001",
      title: "Nhà phố Quận 7",
      transactionType: "SALE",
      propertyTypeCode: "TOWNHOUSE",
      priceVnd: 7800000000,
      areaSqm: 100,
      unitPricePerSqm: 78000000,
      availabilityStatus: "FOR_SALE",
      verificationStatus: "UNVERIFIED",
      sourceId: null,
      notes: "",
      location: null,
      customFields: [],
      createdAt: "2026-12-18T00:00:00.000Z",
      updatedAt: "2026-12-18T00:00:00.000Z",
    });
    vi.mocked(propertyApi.listPropertyTypes).mockResolvedValueOnce([
      {
        code: "TOWNHOUSE",
        categoryGroup: "RESIDENTIAL",
        displayName: "Nhà phố",
        isDefault: true,
        isActive: true,
        sortOrder: 1,
        customFields: [],
      },
    ]);
    vi.mocked(propertyApi.listPropertyMedia).mockResolvedValueOnce([]);
    vi.mocked(propertyApi.getPropertyVerification).mockResolvedValue(
      makeVerificationDetail(),
    );

    renderWithQuery(
      <MemoryRouter initialEntries={["/properties/prop-1"]}>
        <Routes>
          <Route
            path="/properties/:id"
            element={<PropertyDetailPage onSessionExpired={vi.fn()} />}
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText("BDS-0001")).toBeTruthy();
    const verifyTab = await screen.findByRole("tab", {
      name: /Xác minh \(0\/6\)/i,
    });
    fireEvent.click(verifyTab);

    expect(await screen.findByText("Tổng quan xác minh hồ sơ")).toBeTruthy();
    expect(screen.getByText("Pháp lý")).toBeTruthy();
  });

  it("sends note-only payload without status/reverify on VERIFIED group, and supports explicit Xác minh lại", async () => {
    const verifiedInitial = makeVerificationDetail({
      summary: {
        totalGroups: 6,
        verifiedCount: 1,
        inProgressCount: 0,
        needsReverificationCount: 0,
        unverifiedCount: 5,
        pendingGroups: [
          "ADDRESS_LOCATION",
          "PRICE",
          "AREA_FEATURES",
          "IMAGES_CONDITION",
          "OWNER_SOURCE",
        ],
      },
      groups: propertyApi.VERIFICATION_GROUPS.map((group, idx) =>
        group === "LEGAL_STATUS"
          ? {
              id: `v-${idx + 1}`,
              propertyId: "prop-1",
              verificationGroup: group,
              status: "VERIFIED",
              note: "Sổ hồng bản gốc",
              verifiedAt: "2026-12-18T10:00:00.000Z",
            }
          : {
              id: `v-${idx + 1}`,
              propertyId: "prop-1",
              verificationGroup: group,
              status: "UNVERIFIED",
              note: "",
              verifiedAt: null,
            },
      ),
    });

    const noteUpdated = makeVerificationDetail({
      ...verifiedInitial,
      groups: verifiedInitial.groups.map((g) =>
        g.verificationGroup === "LEGAL_STATUS"
          ? { ...g, note: "Sổ hồng bản gốc + trích lục" }
          : g,
      ),
    });

    const reverified = makeVerificationDetail({
      ...noteUpdated,
      groups: noteUpdated.groups.map((g) =>
        g.verificationGroup === "LEGAL_STATUS"
          ? { ...g, verifiedAt: "2026-12-18T14:00:00.000Z" }
          : g,
      ),
    });

    vi.mocked(propertyApi.getPropertyVerification)
      .mockResolvedValueOnce(verifiedInitial)
      .mockResolvedValueOnce(noteUpdated)
      .mockResolvedValueOnce(reverified);

    vi.mocked(propertyApi.updatePropertyVerificationGroup)
      .mockResolvedValueOnce(noteUpdated)
      .mockResolvedValueOnce(reverified);

    renderWithQuery(
      <PropertyVerificationTab
        propertyId="prop-1"
        onSessionExpired={vi.fn()}
      />,
    );

    const noteInput = (await screen.findByLabelText(
      "Ghi chú Pháp lý",
    )) as HTMLTextAreaElement;
    fireEvent.change(noteInput, {
      target: { value: "Sổ hồng bản gốc + trích lục" },
    });

    const legalCard = screen.getByTestId("verification-group-LEGAL_STATUS");
    const saveBtn = Array.from(legalCard.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Lưu nhóm"),
    )!;
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(propertyApi.updatePropertyVerificationGroup).toHaveBeenCalledWith(
        "prop-1",
        "LEGAL_STATUS",
        { note: "Sổ hồng bản gốc + trích lục" },
      );
    });

    const reverifyBtn = Array.from(legalCard.querySelectorAll("button")).find(
      (b) => b.textContent?.includes("Xác minh lại"),
    )!;
    fireEvent.click(reverifyBtn);

    await waitFor(() => {
      expect(propertyApi.updatePropertyVerificationGroup).toHaveBeenCalledWith(
        "prop-1",
        "LEGAL_STATUS",
        { reverify: true },
      );
    });
    expect(
      await screen.findByText('Đã xác minh lại nhóm "Pháp lý".'),
    ).toBeTruthy();
  });
});
