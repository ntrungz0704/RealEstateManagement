import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { FolderPlus, Pencil, Plus, Search, Sparkles, X } from "lucide-react";
import { PageContainer } from "../../components/layout/PageContainer";
import { PageHeader } from "../../components/layout/PageHeader";
import { listProperties } from "../property/property.api";
import {
  addToShortlist,
  fetchShortlist,
  removeFromShortlist,
  updateShortlistNote,
  type ShortlistItem,
} from "./shortlistApi";

const FOLDERS_KEY = "rem_shortlist_folders_v1";
const ITEM_FOLDERS_KEY = "rem_shortlist_item_folders_v1";

function loadFolders(): string[] {
  try {
    const raw = localStorage.getItem(FOLDERS_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string" && x.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

function loadItemFolders(): Record<string, string> {
  try {
    const raw = localStorage.getItem(ITEM_FOLDERS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

const ROW_HEIGHT = 68;
const LIST_VIEWPORT_HEIGHT = 320;
const OVERSCAN = 5;

function normalizeVi(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

const KNOWN_VN_LOCATIONS: Array<[string, string]> = [
  // TP.HCM — City & all 22 traditional districts / Thu Duc City (longest-first)
  ["tp ho chi minh", "TP Hồ Chí Minh"],
  ["ho chi minh", "TP Hồ Chí Minh"],
  ["binh thanh", "Bình Thạnh"],
  ["binh chanh", "Bình Chánh"],
  ["phu nhuan", "Phú Nhuận"],
  ["tan binh", "Tân Bình"],
  ["binh tan", "Bình Tân"],
  ["tan phu", "Tân Phú"],
  ["thu duc", "Thủ Đức"],
  ["go vap", "Gò Vấp"],
  ["hoc mon", "Hóc Môn"],
  ["can gio", "Cần Giờ"],
  ["nha be", "Nhà Bè"],
  ["cu chi", "Củ Chi"],
  ["quan 12", "Quận 12"],
  ["quan 11", "Quận 11"],
  ["quan 10", "Quận 10"],
  ["quan 9", "Quận 9"],
  ["quan 8", "Quận 8"],
  ["quan 7", "Quận 7"],
  ["quan 6", "Quận 6"],
  ["quan 5", "Quận 5"],
  ["quan 4", "Quận 4"],
  ["quan 3", "Quận 3"],
  ["quan 2", "Quận 2"],
  ["quan 1", "Quận 1"],
  // TP.HCM — Major wards, urban areas & 2025/2026 merged wards
  ["dong hung thuan", "Đông Hưng Thuận"],
  ["tang nhon phu", "Tăng Nhơn Phú"],
  ["binh hung hoa", "Bình Hưng Hòa"],
  ["trung my tay", "Trung Mỹ Tây"],
  ["tan thoi hiep", "Tân Thới Hiệp"],
  ["thanh my tay", "Thạnh Mỹ Tây"],
  ["thong tay hoi", "Thông Tây Hội"],
  ["cau ong lanh", "Cầu Ông Lãnh"],
  ["binh tri dong", "Bình Trị Đông"],
  ["tan son nhat", "Tân Sơn Nhất"],
  ["tan son hoa", "Tân Sơn Hòa"],
  ["tan son nhi", "Tân Sơn Nhì"],
  ["phu tho hoa", "Phú Thọ Hòa"],
  ["phu my hung", "Phú Mỹ Hưng"],
  ["an phu dong", "An Phú Đông"],
  ["vo thi sau", "Võ Thị Sáu"],
  ["phuoc long", "Phước Long"],
  ["long truong", "Long Trường"],
  ["hiep binh", "Hiệp Bình"],
  ["linh xuan", "Linh Xuân"],
  ["binh trung", "Bình Trưng"],
  ["thao dien", "Thảo Điền"],
  ["thu thiem", "Thủ Thiêm"],
  ["phu thanh", "Phú Thạnh"],
  ["hoa thanh", "Hòa Thạnh"],
  ["binh thoi", "Bình Thới"],
  ["minh phung", "Minh Phụng"],
  ["chanh hung", "Chánh Hưng"],
  ["hanh thong", "Hạnh Thông"],
  ["duc nhuan", "Đức Nhuận"],
  ["tan thuan", "Tân Thuận"],
  ["phu thuan", "Phú Thuận"],
  ["xom chieu", "Xóm Chiếu"],
  ["khanh hoi", "Khánh Hội"],
  ["dien hong", "Diên Hồng"],
  ["vuon lai", "Vườn Lài"],
  ["vinh hoi", "Vĩnh Hội"],
  ["ben nghe", "Bến Nghé"],
  ["ben thanh", "Bến Thành"],
  ["tan dinh", "Tân Định"],
  ["cho quan", "Chợ Quán"],
  ["cho lon", "Chợ Lớn"],
  ["binh tay", "Bình Tây"],
  ["binh phu", "Bình Phú"],
  ["binh tien", "Bình Tiên"],
  ["binh dong", "Bình Đông"],
  ["binh quoi", "Bình Quới"],
  ["binh hoa", "Bình Hòa"],
  ["gia dinh", "Gia Định"],
  ["cau kieu", "Cầu Kiệu"],
  ["hoa hung", "Hòa Hưng"],
  ["hoa binh", "Hòa Bình"],
  ["bay hien", "Bảy Hiền"],
  ["tay thanh", "Tây Thạnh"],
  ["tan son", "Tân Sơn"],
  ["tan hoa", "Tân Hòa"],
  ["tan quy", "Tân Quý"],
  ["tan tao", "Tân Tạo"],
  ["tan hung", "Tân Hưng"],
  ["tan my", "Tân Mỹ"],
  ["an nhon", "An Nhơn"],
  ["an dong", "An Đông"],
  ["an lac", "An Lạc"],
  ["an hoi", "An Hội"],
  ["an phu", "An Phú"],
  ["cat lai", "Cát Lái"],
  ["da kao", "Đa Kao"],
  ["phu tho", "Phú Thọ"],
  ["phu lam", "Phú Lâm"],
  ["phu dinh", "Phú Định"],
  ["thoi an", "Thới An"],
  ["sai gon", "Sài Gòn"],
  ["sala", "Sala"],
  // Other major Vietnamese provinces / cities
  ["ba ria vung tau", "Bà Rịa - Vũng Tàu"],
  ["binh duong", "Bình Dương"],
  ["dong nai", "Đồng Nai"],
  ["vung tau", "Vũng Tàu"],
  ["long an", "Long An"],
  ["can tho", "Cần Thơ"],
  ["da nang", "Đà Nẵng"],
  ["hai phong", "Hải Phòng"],
  ["nha trang", "Nha Trang"],
  ["da lat", "Đà Lạt"],
  ["ha noi", "Hà Nội"],
];

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export interface ExtractedFolderLocation {
  token: string;
  displayLabel: string;
}

/**
 * Extracts only the real-estate location (token + Vietnamese display label)
 * from a Shortlist folder name (e.g. "tân bình anh trung" -> { token: "tan binh", displayLabel: "Tân Bình" }),
 * keeping customer names strictly separate from location suggestions.
 * Never mutates the user's folder display name.
 */
export function extractFolderLocation(
  folderName: string,
): ExtractedFolderLocation | null {
  if (!folderName || folderName === "ALL") return null;
  const normalized = normalizeVi(folderName)
    .replace(/[-–—|/_,()]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (normalized.length < 2) return null;

  // 1. Prefer exact word-boundary match against known Vietnamese locations (full HCMC + major provinces)
  for (const [locToken, displayLabel] of KNOWN_VN_LOCATIONS) {
    const pattern = new RegExp(`(?:^|\\s)${escapeRegex(locToken)}(?:$|\\s)`);
    if (pattern.test(normalized)) {
      return { token: locToken, displayLabel };
    }
  }

  // 2. Compact district shorthand (e.g. "q7 anh trung" -> "quan 7" / "Quận 7")
  const compactDistrict = normalized.match(/(?:^|\s)q\.?\s*(1[0-2]|[1-9])(?:\s|$)/);
  if (compactDistrict) {
    return {
      token: `quan ${compactDistrict[1]}`,
      displayLabel: `Quận ${compactDistrict[1]}`,
    };
  }

  // 3. Fallback: strip customer honorific + trailing customer name (e.g. "anh trung", "chi hoa")
  const withoutCustomer = normalized
    .replace(/\b(anh|chi|chu|co|bac|ong|ba|khach|kh|mr|ms|mrs)\.?\b.*$/i, " ")
    .replace(/\b(quan|huyen|phuong|xa|thanh pho|tp\.?|tinh|khu vuc)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (withoutCustomer.length < 2) return null;
  return { token: withoutCustomer, displayLabel: withoutCustomer };
}

export function extractFolderLocationToken(folderName: string): string | null {
  return extractFolderLocation(folderName)?.token ?? null;
}

function formatPriceVnd(price: number | null): string {
  if (price === null) return "—";
  if (price >= 1_000_000_000) {
    return `${(price / 1_000_000_000).toFixed(2).replace(/\.00$/, "")} tỷ`;
  }
  if (price >= 1_000_000) {
    return `${Math.round(price / 1_000_000)} triệu`;
  }
  return price.toLocaleString("vi-VN");
}

export function ShortlistPage() {
  const queryClient = useQueryClient();
  const [editingPropertyId, setEditingPropertyId] = useState<string | null>(
    null,
  );
  const [noteDraft, setNoteDraft] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [folders, setFolders] = useState<string[]>(loadFolders);
  const [itemFolders, setItemFolders] =
    useState<Record<string, string>>(loadItemFolders);
  const [activeFolder, setActiveFolder] = useState<string>("ALL");
  const [newFolderName, setNewFolderName] = useState("");
  const [showNewFolder, setShowNewFolder] = useState(false);

  const [quickSearch, setQuickSearch] = useState("");
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [scrollTop, setScrollTop] = useState(0);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!showQuickAdd) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowQuickAdd(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showQuickAdd]);

  const quickSearchQuery = useInfiniteQuery({
    queryKey: ["shortlist-quick-search", quickSearch],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      listProperties({
        keyword: quickSearch.trim() || undefined,
        page: pageParam,
        pageSize: 50,
      }),
    getNextPageParam: (lastPage) => {
      const { page, totalPages } = lastPage.pagination;
      return page < totalPages ? page + 1 : undefined;
    },
    enabled: showQuickAdd,
  });

  const folderLoc = useMemo(
    () => extractFolderLocation(activeFolder),
    [activeFolder],
  );
  const folderLocToken = folderLoc?.token ?? null;

  // Dedicated backend query to surface matching properties from the ENTIRE database (not just loaded pages)
  const folderSuggestQuery = useQuery({
    queryKey: ["shortlist-folder-suggest", folderLocToken, quickSearch],
    queryFn: () =>
      listProperties({
        keyword: folderLocToken ?? undefined,
        page: 1,
        pageSize: 50,
      }),
    enabled: showQuickAdd && Boolean(folderLocToken) && !quickSearch.trim(),
  });

  const quickAddList = useMemo(() => {
    const raw =
      quickSearchQuery.data?.pages.flatMap((page) => page.items) ?? [];
    const suggestedFromDb =
      !quickSearch.trim() && folderLocToken
        ? (folderSuggestQuery.data?.items ?? [])
        : [];

    const seen = new Set<string>();
    const matched: Array<{ prop: (typeof raw)[number]; suggested: boolean }> =
      [];
    const others: Array<{ prop: (typeof raw)[number]; suggested: boolean }> =
      [];

    // 1. Add DB-matched folder suggestions first (verified against location/title)
    if (folderLocToken) {
      for (const p of suggestedFromDb) {
        if (seen.has(p.id)) continue;
        const locText = normalizeVi(
          [
            p.location?.ward,
            p.location?.district,
            p.location?.province,
            p.location?.fullAddress,
            p.title,
          ]
            .filter(Boolean)
            .join(" "),
        );
        if (locText.includes(folderLocToken)) {
          seen.add(p.id);
          matched.push({ prop: p, suggested: true });
        }
      }
    }

    // 2. Add remaining loaded pages (boosting any location match if searching)
    for (const p of raw) {
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      if (folderLocToken) {
        const locText = normalizeVi(
          [
            p.location?.ward,
            p.location?.district,
            p.location?.province,
            p.location?.fullAddress,
          ]
            .filter(Boolean)
            .join(" "),
        );
        if (locText && locText.includes(folderLocToken)) {
          matched.push({ prop: p, suggested: true });
          continue;
        }
      }
      others.push({ prop: p, suggested: false });
    }

    return {
      items: [...matched, ...others],
      suggestedCount: matched.length,
    };
  }, [
    quickSearchQuery.data,
    folderSuggestQuery.data,
    folderLocToken,
    quickSearch,
  ]);

  const totalQuickCount = quickAddList.items.length;
  const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const endIdx = Math.min(
    totalQuickCount,
    Math.ceil((scrollTop + LIST_VIEWPORT_HEIGHT) / ROW_HEIGHT) + OVERSCAN,
  );
  const visibleQuickItems = quickAddList.items.slice(startIdx, endIdx);
  const topSpacerHeight = startIdx * ROW_HEIGHT;
  const bottomSpacerHeight = Math.max(0, (totalQuickCount - endIdx) * ROW_HEIGHT);

  const handleQuickListScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    setScrollTop(el.scrollTop);
    if (
      el.scrollTop + el.clientHeight >= el.scrollHeight - 220 &&
      quickSearchQuery.hasNextPage &&
      !quickSearchQuery.isFetchingNextPage
    ) {
      void quickSearchQuery.fetchNextPage();
    }
  };

  const addMutation = useMutation({
    mutationFn: (propertyId: string) => addToShortlist(propertyId),
    onSuccess: (_res, propertyId) => {
      if (activeFolder !== "ALL") {
        const nextMap = { ...itemFolders, [propertyId]: activeFolder };
        setItemFolders(nextMap);
        try {
          localStorage.setItem(ITEM_FOLDERS_KEY, JSON.stringify(nextMap));
        } catch {
          // ignore storage quota errors
        }
      }
      void queryClient.invalidateQueries({ queryKey: ["shortlist"] });
      void queryClient.invalidateQueries({ queryKey: ["properties"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });

  const handleCreateFolder = () => {
    const name = newFolderName.trim();
    if (!name || folders.includes(name)) return;
    const next = [...folders, name];
    setFolders(next);
    setActiveFolder(name);
    setNewFolderName("");
    setShowNewFolder(false);
    try {
      localStorage.setItem(FOLDERS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleRenameFolder = (oldName: string) => {
    const raw = window.prompt("Nhập tên mới cho thư mục:", oldName);
    const nextName = raw?.trim();
    if (!nextName || nextName === oldName || folders.includes(nextName)) return;
    const nextFolders = folders.map((f) => (f === oldName ? nextName : f));
    const nextMap: Record<string, string> = {};
    for (const [propId, f] of Object.entries(itemFolders)) {
      nextMap[propId] = f === oldName ? nextName : f;
    }
    setFolders(nextFolders);
    setItemFolders(nextMap);
    if (activeFolder === oldName) setActiveFolder(nextName);
    try {
      localStorage.setItem(FOLDERS_KEY, JSON.stringify(nextFolders));
      localStorage.setItem(ITEM_FOLDERS_KEY, JSON.stringify(nextMap));
    } catch {
      // ignore
    }
  };

  const handleDeleteFolder = async (folderName: string) => {
    const idsInFolder = items
      .filter((it) => itemFolders[it.propertyId] === folderName)
      .map((it) => it.propertyId);
    const confirmMsg =
      idsInFolder.length > 0
        ? `Xóa thư mục "${folderName}" và gỡ luôn ${idsInFolder.length} BĐS bên trong khỏi Shortlist? (BĐS gốc trong Kho BĐS vẫn được giữ nguyên.)`
        : `Xóa thư mục "${folderName}"?`;
    if (!window.confirm(confirmMsg)) {
      return;
    }
    const nextFolders = folders.filter((f) => f !== folderName);
    const nextMap: Record<string, string> = {};
    for (const [propId, f] of Object.entries(itemFolders)) {
      if (f !== folderName) nextMap[propId] = f;
    }
    setFolders(nextFolders);
    setItemFolders(nextMap);
    if (activeFolder === folderName) setActiveFolder("ALL");
    try {
      localStorage.setItem(FOLDERS_KEY, JSON.stringify(nextFolders));
      localStorage.setItem(ITEM_FOLDERS_KEY, JSON.stringify(nextMap));
    } catch {
      // ignore
    }
    if (idsInFolder.length > 0) {
      await Promise.allSettled(
        idsInFolder.map((propId) => removeFromShortlist(propId)),
      );
      void queryClient.invalidateQueries({ queryKey: ["shortlist"] });
      void queryClient.invalidateQueries({ queryKey: ["properties"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    }
  };

  const handleAssignFolder = (propertyId: string, folder: string) => {
    const nextMap = { ...itemFolders };
    if (!folder) {
      delete nextMap[propertyId];
    } else {
      nextMap[propertyId] = folder;
    }
    setItemFolders(nextMap);
    try {
      localStorage.setItem(ITEM_FOLDERS_KEY, JSON.stringify(nextMap));
    } catch {
      // ignore
    }
  };

  const shortlistQuery = useQuery({
    queryKey: ["shortlist"],
    queryFn: fetchShortlist,
  });

  const updateNoteMutation = useMutation({
    mutationFn: ({
      propertyId,
      note,
    }: {
      propertyId: string;
      note: string | null;
    }) => updateShortlistNote(propertyId, note),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["shortlist"] });
      void queryClient.invalidateQueries({ queryKey: ["properties"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setEditingPropertyId(null);
      setNoteDraft("");
      setNoteError(null);
    },
    onError: (err) => {
      setNoteError(
        err instanceof Error ? err.message : "Không thể cập nhật ghi chú.",
      );
    },
  });

  const removeMutation = useMutation({
    mutationFn: (propertyId: string) => removeFromShortlist(propertyId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["shortlist"] });
      void queryClient.invalidateQueries({ queryKey: ["properties"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setConfirmRemoveId(null);
    },
  });

  const startEditNote = (item: ShortlistItem) => {
    setEditingPropertyId(item.propertyId);
    setNoteDraft(item.note ?? "");
    setNoteError(null);
  };

  const handleSaveNote = (propertyId: string) => {
    const trimmed = noteDraft.trim();
    if (trimmed.length > 500) {
      setNoteError("Ghi chú tối đa 500 ký tự.");
      return;
    }
    updateNoteMutation.mutate({
      propertyId,
      note: trimmed.length === 0 ? null : trimmed,
    });
  };

  const items = shortlistQuery.data ?? [];
  const filteredItems =
    activeFolder === "ALL"
      ? items
      : items.filter((it) => itemFolders[it.propertyId] === activeFolder);
  const existingIds = new Set(items.map((it) => it.propertyId));

  return (
    <PageContainer>
      <PageHeader
        title="Shortlist"
        actions={
          filteredItems.length > 0 ? (
            <button
              type="button"
              onClick={() => setShowQuickAdd((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold shadow-sm transition-colors ${
                showQuickAdd
                  ? "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  : "bg-blue-600 text-white hover:bg-blue-700"
              }`}
            >
              {showQuickAdd ? (
                <>
                  <X className="h-4 w-4" />
                  Đóng tìm kiếm
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  Thêm BĐS tại đây
                </>
              )}
            </button>
          ) : undefined
        }
      />

      {/* Folder Tabs */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveFolder("ALL")}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
            activeFolder === "ALL"
              ? "bg-slate-900 text-white"
              : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          Tất cả ({items.length})
        </button>
        {folders.map((folder) => {
          const count = items.filter(
            (it) => itemFolders[it.propertyId] === folder,
          ).length;
          const isActive = activeFolder === folder;
          return (
            <div
              key={folder}
              className={`inline-flex items-center rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? "bg-blue-600 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <button
                type="button"
                onClick={() => setActiveFolder(folder)}
                className="px-3 py-1.5"
              >
                📁 {folder} ({count})
              </button>
              <button
                type="button"
                onClick={() => handleRenameFolder(folder)}
                title={`Đổi tên thư mục ${folder}`}
                aria-label={`Đổi tên thư mục ${folder}`}
                className={`p-1.5 ${
                  isActive
                    ? "text-blue-100 hover:text-white"
                    : "text-slate-400 hover:text-slate-700"
                }`}
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteFolder(folder)}
                title={`Xóa thư mục ${folder}`}
                aria-label={`Xóa thư mục ${folder}`}
                className={`rounded-r-lg p-1.5 pr-2 ${
                  isActive
                    ? "text-blue-100 hover:text-white"
                    : "text-slate-400 hover:text-red-600"
                }`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
        {showNewFolder ? (
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleCreateFolder();
                }
              }}
              placeholder="Tên thư mục mới..."
              className="rounded-lg border border-slate-300 px-2.5 py-1 text-sm focus:border-blue-600 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleCreateFolder}
              className="rounded-lg bg-blue-600 px-3 py-1 text-sm font-medium text-white hover:bg-blue-700"
            >
              Tạo
            </button>
            <button
              type="button"
              onClick={() => setShowNewFolder(false)}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-sm text-slate-600"
            >
              Hủy
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setShowNewFolder(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-600 hover:border-blue-400 hover:text-blue-700"
          >
            <FolderPlus className="h-4 w-4" />
            Tạo thư mục
          </button>
        )}
      </div>

      {/* Quick Add Property right inside Shortlist */}
      {showQuickAdd && (
        <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-blue-900">
              Thêm nhanh BĐS vào Shortlist
              {activeFolder !== "ALL" ? ` (Thư mục: ${activeFolder})` : ""}
            </span>
            <button
              type="button"
              onClick={() => setShowQuickAdd(false)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-3.5 w-3.5" />
              Đóng
            </button>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={quickSearch}
              onChange={(e) => setQuickSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setShowQuickAdd(false);
                }
              }}
              placeholder="Tìm nhanh theo mã BDS-*, tiêu đề, địa chỉ để thêm ngay vào Shortlist (Esc để đóng)..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>
              Đã tải <strong>{totalQuickCount}</strong> BĐS
              {quickSearchQuery.data?.pages[0]?.pagination.total
                ? ` / ${quickSearchQuery.data.pages[0].pagination.total.toLocaleString("vi-VN")} tổng kho`
                : ""}
              {quickAddList.suggestedCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    scrollContainerRef.current?.scrollTo({
                      top: 0,
                      behavior: "smooth",
                    });
                  }}
                  className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800 hover:bg-amber-200"
                  title="Cuộn lên đầu để xem các căn đề xuất"
                >
                  <Sparkles className="h-3 w-3" />
                  Đề xuất {quickAddList.suggestedCount} căn khớp khu vực "{folderLoc?.displayLabel ?? activeFolder}"
                </button>
              )}
            </span>
            {quickSearchQuery.isFetchingNextPage && (
              <span className="text-blue-600">Đang tải thêm...</span>
            )}
          </div>
          <div
            ref={scrollContainerRef}
            onScroll={handleQuickListScroll}
            style={{ height: LIST_VIEWPORT_HEIGHT }}
            className="overflow-y-auto rounded-lg border border-slate-200 bg-white"
          >
            <div style={{ height: topSpacerHeight }} />
            <div className="divide-y divide-slate-200">
              {visibleQuickItems.map(({ prop: p, suggested }) => {
                const already = existingIds.has(p.id);
                const addr = [
                  p.location?.fullAddress,
                  p.location?.ward,
                  p.location?.district,
                  p.location?.province,
                ]
                  .filter(Boolean)
                  .join(", ");
                return (
                  <div
                    key={p.id}
                    style={{ height: ROW_HEIGHT }}
                    className={`flex items-center justify-between gap-3 px-3 text-sm ${
                      suggested
                        ? "bg-amber-50/60 hover:bg-amber-50"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="font-mono text-xs font-semibold text-slate-500">
                          {p.code}
                        </span>
                        <span className="truncate font-medium text-slate-900">
                          {p.title}
                        </span>
                        {suggested && (
                          <span className="shrink-0 inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            <Sparkles className="h-2.5 w-2.5" />
                            Đề xuất
                          </span>
                        )}
                        <span className="shrink-0 text-xs font-semibold text-blue-700">
                          {formatPriceVnd(p.priceVnd)}
                        </span>
                        {p.areaSqm !== null && (
                          <span className="shrink-0 text-xs text-slate-500">
                            · {p.areaSqm} m²
                          </span>
                        )}
                      </div>
                      {addr && (
                        <div className="mt-0.5 truncate text-xs text-slate-500">
                          📍 {addr}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={already || addMutation.isPending}
                      onClick={() => addMutation.mutate(p.id)}
                      className="shrink-0 rounded-md bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500"
                    >
                      {already ? "Đã có" : "+ Thêm"}
                    </button>
                  </div>
                );
              })}
            </div>
            <div style={{ height: bottomSpacerHeight }} />
          </div>
        </div>
      )}

      {shortlistQuery.isLoading ? (
        <div
          className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500"
          data-testid="shortlist-loading"
        >
          Đang tải danh sách Shortlist...
        </div>
      ) : shortlistQuery.isError ? (
        <div
          className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800"
          role="alert"
        >
          <p className="font-medium">Không thể tải danh sách Shortlist.</p>
          <button
            type="button"
            onClick={() => void shortlistQuery.refetch()}
            className="mt-3 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-800"
          >
            Thử lại
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-sm font-medium text-slate-800">
            {activeFolder === "ALL"
              ? "Chưa có bất động sản nào trong Shortlist."
              : `Chưa có bất động sản nào trong thư mục "${activeFolder}".`}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Tìm nhanh và thêm bất động sản từ Kho BĐS ngay tại đây.
          </p>
          <button
            type="button"
            onClick={() => setShowQuickAdd(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Thêm BĐS tại đây
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Bất động sản</th>
                <th className="px-4 py-3">Giá / Diện tích</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3">Ghi chú</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredItems.map((item) => {
                const isEditing = editingPropertyId === item.propertyId;
                const isConfirming = confirmRemoveId === item.propertyId;
                return (
                  <tr key={item.id} className="align-top hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">
                        {item.propertyMissing ? (
                          <span>BĐS không còn tồn tại ({item.propertyId})</span>
                        ) : (
                          <Link
                            to={`/properties/${item.propertyId}`}
                            className="hover:underline"
                          >
                            {item.propertyTitle ?? item.propertyId}
                          </Link>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                        <span>{item.propertyCode ?? "—"}</span>
                        {folders.length > 0 && (
                          <select
                            aria-label="Chọn thư mục Shortlist"
                            value={itemFolders[item.propertyId] ?? ""}
                            onChange={(e) =>
                              handleAssignFolder(
                                item.propertyId,
                                e.target.value,
                              )
                            }
                            className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] text-slate-700"
                          >
                            <option value="">Chưa phân thư mục</option>
                            {folders.map((f) => (
                              <option key={f} value={f}>
                                📁 {f}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      <div>{formatPriceVnd(item.price)}</div>
                      <div className="text-xs text-slate-500">
                        {item.area !== null ? `${item.area} m²` : "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {item.propertyDeleted && (
                          <span className="inline-flex rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-medium text-rose-800">
                            BĐS đã xóa
                          </span>
                        )}
                        {item.availabilityStatus && (
                          <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                            {item.availabilityStatus}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="min-w-[220px] px-4 py-3">
                      {isEditing ? (
                        <div className="space-y-2">
                          <textarea
                            value={noteDraft}
                            onChange={(e) => setNoteDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                handleSaveNote(item.propertyId);
                              }
                            }}
                            rows={2}
                            maxLength={520}
                            aria-label="Ghi chú Shortlist"
                            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
                            placeholder="Enter để lưu, Shift+Enter để xuống dòng (tối đa 500 ký tự)..."
                          />
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span>{noteDraft.trim().length}/500</span>
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingPropertyId(null)}
                                className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
                              >
                                Hủy
                              </button>
                              <button
                                type="button"
                                disabled={updateNoteMutation.isPending}
                                onClick={() => handleSaveNote(item.propertyId)}
                                className="rounded bg-slate-900 px-2 py-1 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                              >
                                Lưu
                              </button>
                            </div>
                          </div>
                          {noteError && (
                            <p className="text-xs text-rose-600">{noteError}</p>
                          )}
                        </div>
                      ) : (
                        <div className="text-xs text-slate-700">
                          {item.note ? (
                            <p className="whitespace-pre-wrap">{item.note}</p>
                          ) : (
                            <span className="text-slate-400">
                              Chưa có ghi chú
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        {!isEditing && (
                          <button
                            type="button"
                            onClick={() => startEditNote(item)}
                            className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            {item.note ? "Sửa ghi chú" : "Thêm ghi chú"}
                          </button>
                        )}
                        {isConfirming ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={removeMutation.isPending}
                              onClick={() =>
                                removeMutation.mutate(item.propertyId)
                              }
                              className="rounded bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
                            >
                              Xác nhận gỡ
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveId(null)}
                              className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveId(item.propertyId)}
                            className="rounded border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                          >
                            Gỡ
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </PageContainer>
  );
}