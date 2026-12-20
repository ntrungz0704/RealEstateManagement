import { Building2, X } from "lucide-react";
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
  const navContent = (
    <div className="flex h-full flex-col bg-[#0f172a] text-slate-200">
      <div className="flex h-14 items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
            <Building2 className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-white">
              {vi.app.brand}
            </p>
            <p className="text-[11px] text-slate-400">{vi.app.subtitle}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label={vi.topbar.closeMenu}
          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav
        aria-label="Điều hướng chính"
        className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
      >
        {GROUP_ORDER.map((groupKey) => {
          const items = MVP_NAV_ITEMS.filter((item) => item.group === groupKey);
          return (
            <div key={groupKey}>
              <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {vi.navGroups[groupKey]}
              </p>
              <ul className="space-y-1">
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
                            "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                            isActive
                              ? "bg-blue-600 text-white shadow-sm"
                              : "text-slate-300 hover:bg-slate-800/80 hover:text-white",
                          )
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" />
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
      {/* Desktop/Laptop Fixed Sticky Navy Sidebar (240px) at >= 1024px (P2-04) */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r border-slate-800 bg-[#0f172a] lg:block">
        {navContent}
      </aside>

      {/* Mobile/Tablet Drawer at < 1024px */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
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
