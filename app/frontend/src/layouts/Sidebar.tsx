import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { NavLink } from "react-router-dom";
import { cn } from "../lib/utils";
import { vi } from "../shared/i18n/vi";
import { MVP_NAV_ITEMS, type NavGroupKey } from "../shared/navigation";

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const GROUP_ORDER: NavGroupKey[] = ["workspace", "supply", "crm", "system"];

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!mobileOpen) {
      if (previousFocusRef.current) {
        previousFocusRef.current.focus();
        previousFocusRef.current = null;
      }
      return;
    }
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseMobile();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const navContent = (
    <div className="flex h-full flex-col bg-[#0f172a] text-slate-200">
      <div className="flex h-16 items-center justify-between border-b border-slate-800/90 px-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-md shadow-blue-900/40 ring-1 ring-white/15">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-5 w-5"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 10.5L12 3l9 7.5" />
              <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
              <path d="M9.5 21v-6h5v6" />
            </svg>
          </div>
          <div className="min-w-0">
            <p className="truncate text-[15px] font-bold tracking-tight text-white">
              {vi.app.brand}
            </p>
            <p className="truncate text-[11px] font-medium text-blue-300/80">
              Brokerage OS
            </p>
          </div>
        </div>
        <button
          ref={closeBtnRef}
          type="button"
          onClick={onCloseMobile}
          aria-label={vi.topbar.closeMenu}
          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav
        aria-label="Điều hướng chính"
        className="flex-1 space-y-5 overflow-y-auto px-3.5 py-5"
      >
        {GROUP_ORDER.map((groupKey) => {
          const items = MVP_NAV_ITEMS.filter((item) => item.group === groupKey);
          return (
            <div key={groupKey}>
              <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {vi.navGroups[groupKey]}
              </p>
              <ul className="space-y-1.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.id}>
                      <NavLink
                        to={item.path}
                        end={item.path === "/"}
                        onClick={onCloseMobile}
                        className={({ isActive }) =>
                          cn(
                            "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14.5px] font-medium transition-colors",
                            isActive
                              ? "bg-blue-600 text-white shadow-sm"
                              : "text-slate-300 hover:bg-slate-800/80 hover:text-white",
                          )
                        }
                      >
                        <Icon className="h-[18px] w-[18px] shrink-0" />
                        <span>{item.label}</span>
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>
    </div>
  );

  return (
    <>
      {/* Desktop/Laptop Fixed Navy Sidebar (264px) at >= 1024px — immune to modal overflow:hidden */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden h-screen w-[264px] border-r border-slate-800 bg-[#0f172a] lg:block">
        {navContent}
      </aside>
      <div className="hidden w-[264px] shrink-0 lg:block" aria-hidden="true" />

      {/* Mobile/Tablet Drawer at < 1024px */}
      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu điều hướng"
          className="fixed inset-0 z-40 flex lg:hidden"
        >
          <div
            className="fixed inset-0 bg-slate-950/50"
            aria-hidden="true"
            onClick={onCloseMobile}
          />
          <aside className="relative z-50 w-64 border-r border-slate-800 bg-[#0f172a] shadow-2xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
