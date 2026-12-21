import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, FolderPlus, Star, Trash2, X } from "lucide-react";
import { addToShortlist, removeFromShortlist } from "./shortlistApi";

const FOLDERS_KEY = "rem_shortlist_folders_v1";
const ITEM_FOLDERS_KEY = "rem_shortlist_item_folders_v1";

function readFolders(): string[] {
  try {
    const raw = localStorage.getItem(FOLDERS_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? parsed.filter(
          (x): x is string => typeof x === "string" && x.trim().length > 0,
        )
      : [];
  } catch {
    return [];
  }
}

function readItemFolders(): Record<string, string> {
  try {
    const raw = localStorage.getItem(ITEM_FOLDERS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

interface ShortlistFolderPopoverProps {
  propertyId: string;
  propertyCode: string;
  isShortlisted: boolean;
  onChanged: () => void;
}

export function ShortlistFolderPopover({
  propertyId,
  propertyCode,
  isShortlisted,
  onChanged,
}: ShortlistFolderPopoverProps) {
  const [open, setOpen] = useState(false);
  const [folders, setFolders] = useState<string[]>([]);
  const [currentFolder, setCurrentFolder] = useState<string>("");
  const [newFolderName, setNewFolderName] = useState("");
  const [busy, setBusy] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(
    null,
  );
  const [isMobile, setIsMobile] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setFolders(readFolders());
    setCurrentFolder(readItemFolders()[propertyId] ?? "");

    const updatePosition = () => {
      const mobile = window.innerWidth < 640;
      setIsMobile(mobile);
      if (mobile || !triggerRef.current) {
        setCoords(null);
        return;
      }
      const rect = triggerRef.current.getBoundingClientRect();
      const popoverW = 280;
      const popoverH = 290;
      const left = Math.max(
        12,
        Math.min(rect.right - popoverW, window.innerWidth - popoverW - 12),
      );
      const openUp = rect.bottom + popoverH > window.innerHeight - 12;
      const top = openUp
        ? Math.max(12, rect.top - popoverH - 6)
        : rect.bottom + 6;
      setCoords({ top, left });
    };

    updatePosition();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        panelRef.current &&
        !panelRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("mousedown", onClickOutside);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("mousedown", onClickOutside);
    };
  }, [open, propertyId]);

  const assignAndSave = async (folderName: string) => {
    if (busy) return;
    setBusy(true);
    try {
      if (!isShortlisted) {
        await addToShortlist(propertyId);
      }
      const map = readItemFolders();
      if (!folderName) {
        delete map[propertyId];
      } else {
        map[propertyId] = folderName;
      }
      try {
        localStorage.setItem(ITEM_FOLDERS_KEY, JSON.stringify(map));
      } catch {
        // ignore storage errors
      }
      setCurrentFolder(folderName);
      onChanged();
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAndAssign = async () => {
    const name = newFolderName.trim();
    if (!name || busy) return;
    const existing = readFolders();
    if (!existing.includes(name)) {
      const next = [...existing, name];
      try {
        localStorage.setItem(FOLDERS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      setFolders(next);
    }
    setNewFolderName("");
    await assignAndSave(name);
  };

  const handleRemove = async () => {
    if (busy) return;
    if (
      !window.confirm(
        `Gỡ ${propertyCode} khỏi Shortlist? (BĐS gốc trong Kho BĐS vẫn được giữ nguyên.)`,
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      await removeFromShortlist(propertyId);
      const map = readItemFolders();
      delete map[propertyId];
      try {
        localStorage.setItem(ITEM_FOLDERS_KEY, JSON.stringify(map));
      } catch {
        // ignore
      }
      setCurrentFolder("");
      onChanged();
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const panelContent = (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Chọn thư mục Shortlist"
      style={
        !isMobile && coords
          ? { position: "fixed", top: coords.top, left: coords.left, width: 280 }
          : undefined
      }
      className={
        isMobile
          ? "fixed inset-x-0 bottom-0 z-[70] rounded-t-2xl border-t border-slate-200 bg-white p-4 pb-6 shadow-2xl"
          : "z-[70] rounded-xl border border-slate-200 bg-white p-3.5 text-left shadow-2xl"
      }
    >
      <div className="mb-2.5 flex items-center justify-between border-b border-slate-100 pb-2">
        <span className="text-xs font-bold text-slate-800 sm:text-xs">
          Lưu {propertyCode} vào Shortlist
        </span>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Đóng"
          className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="max-h-52 space-y-1 overflow-y-auto">
        <button
          type="button"
          disabled={busy}
          onClick={() => void assignAndSave("")}
          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
            isShortlisted && !currentFolder
              ? "bg-blue-50 text-blue-700"
              : "text-slate-700 hover:bg-slate-50"
          }`}
        >
          <span>Tất cả (không phân thư mục)</span>
          {isShortlisted && !currentFolder && (
            <Check className="h-3.5 w-3.5 shrink-0 text-blue-600" />
          )}
        </button>

        {folders.map((folder) => {
          const selected = isShortlisted && currentFolder === folder;
          return (
            <button
              key={folder}
              type="button"
              disabled={busy}
              onClick={() => void assignAndSave(folder)}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                selected
                  ? "bg-blue-50 text-blue-700"
                  : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              <span className="truncate">📁 {folder}</span>
              {selected && (
                <Check className="h-3.5 w-3.5 shrink-0 text-blue-600" />
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex items-center gap-1.5 border-t border-slate-100 pt-2.5">
        <input
          type="text"
          value={newFolderName}
          onChange={(e) => setNewFolderName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void handleCreateAndAssign();
            }
          }}
          placeholder="Tạo thư mục mới..."
          className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
        />
        <button
          type="button"
          disabled={busy || !newFolderName.trim()}
          onClick={() => void handleCreateAndAssign()}
          title="Tạo thư mục và lưu"
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
        >
          <FolderPlus className="h-3.5 w-3.5" />
          Tạo
        </button>
      </div>

      {isShortlisted && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleRemove()}
          className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Gỡ khỏi Shortlist
        </button>
      )}
    </div>
  );

  return (
    <div className="inline-block">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={
          isShortlisted
            ? "Quản lý thư mục Shortlist"
            : "Lưu vào thư mục Shortlist"
        }
        className={`rounded p-1.5 transition-colors ${
          isShortlisted
            ? "text-amber-500 hover:bg-amber-50"
            : "text-slate-400 hover:bg-slate-100 hover:text-amber-500"
        }`}
      >
        <Star className={`h-4 w-4 ${isShortlisted ? "fill-amber-400" : ""}`} />
      </button>

      {open &&
        createPortal(
          <>
            {isMobile && (
              <div
                className="fixed inset-0 z-[65] bg-slate-900/40"
                onClick={() => setOpen(false)}
              />
            )}
            {panelContent}
          </>,
          document.body,
        )}
    </div>
  );
}
