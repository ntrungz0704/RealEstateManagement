import { Bell, ChevronRight, LogOut, Menu, Plus, Search } from "lucide-react";
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { vi } from "../shared/i18n/vi";
import { getBreadcrumbsForPath } from "../shared/navigation";

interface TopbarProps {
  username: string;
  onOpenMobileMenu: () => void;
  onOpenGlobalSearch: () => void;
  onLogout: () => void;
}

export function Topbar({
  username,
  onOpenMobileMenu,
  onOpenGlobalSearch,
  onLogout,
}: TopbarProps) {
  const location = useLocation();
  const breadcrumbs = getBreadcrumbsForPath(location.pathname);
  const [quickOpen, setQuickOpen] = useState(false);
  const [notiOpen, setNotiOpen] = useState(false);

  return (
    <header className="sticky top-0 z-20 flex h-13 items-center justify-between gap-2 border-b border-border-subtle bg-surface px-3 py-2 sm:px-4 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:items-center lg:gap-3">
      {/* Left: Mobile menu button + Breadcrumb */}
      <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label={vi.topbar.openMenu}
          className="inline-flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-md p-1.5 text-text-secondary hover:bg-subtle lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>

        <nav
          aria-label="Breadcrumb"
          className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden text-sm"
        >
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <span
                key={`${crumb.label}-${idx}`}
                className="flex items-center gap-1.5"
              >
                {idx > 0 && (
                  <ChevronRight className="h-3.5 w-3.5 text-text-muted" />
                )}
                {crumb.path && !isLast ? (
                  <Link
                    to={crumb.path}
                    className="text-text-secondary hover:text-text-primary hover:underline"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span
                    aria-current={isLast ? "page" : undefined}
                    className="truncate font-medium text-text-primary"
                  >
                    {crumb.label}
                  </span>
                )}
              </span>
            );
          })}
        </nav>
      </div>

      {/* Center: Global Search Trigger */}
      <button
        type="button"
        onClick={onOpenGlobalSearch}
        aria-label={vi.topbar.searchPlaceholder}
        className="hidden shrink-0 items-center justify-between rounded-md border border-border-strong bg-canvas px-3 py-1.5 text-xs text-text-muted hover:border-text-muted md:flex md:w-48 lg:w-72"
      >
        <span className="flex min-w-0 items-center gap-2 overflow-hidden">
          <Search className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate whitespace-nowrap">
            {vi.topbar.searchPlaceholder}
          </span>
        </span>
        <kbd className="rounded border border-border-subtle bg-surface px-1.5 py-0.5 text-[10px] font-medium text-text-secondary">
          {vi.topbar.searchShortcut}
        </kbd>
      </button>

      {/* Right: Quick Actions, Notification Placeholder, Account & Logout */}
      <div className="flex shrink-0 items-center justify-end gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onOpenGlobalSearch}
          aria-label={vi.topbar.searchPlaceholder}
          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md p-1.5 text-text-secondary hover:bg-subtle md:hidden"
        >
          <Search className="h-4 w-4" />
        </button>

        {/* Quick Actions Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setQuickOpen((prev) => !prev);
              setNotiOpen(false);
            }}
            className="flex items-center gap-1 rounded-md bg-accent px-2.5 py-1.5 text-xs font-medium text-white hover:bg-accent-hover"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{vi.topbar.quickActions}</span>
          </button>

          {quickOpen && (
            <div
              role="menu"
              aria-label={vi.topbar.quickActions}
              className="absolute right-0 mt-1.5 w-64 rounded-lg border border-border-subtle bg-surface p-2 shadow-lg"
            >
              <p className="px-2 py-1 text-[11px] text-text-muted">
                {vi.quickActions.unavailableNotice}
              </p>
              <ul className="mt-1 space-y-0.5 text-xs text-text-muted">
                <li className="rounded px-2 py-1.5 opacity-60">
                  {vi.quickActions.addProperty}
                </li>
                <li className="rounded px-2 py-1.5 opacity-60">
                  {vi.quickActions.addCustomer}
                </li>
                <li className="rounded px-2 py-1.5 opacity-60">
                  {vi.quickActions.logInteraction}
                </li>
                <li className="rounded px-2 py-1.5 opacity-60">
                  {vi.quickActions.importExcel}
                </li>
                <li className="rounded px-2 py-1.5 opacity-60">
                  {vi.quickActions.crawlUrl}
                </li>
              </ul>
            </div>
          )}
        </div>

        {/* Notification Trigger + Placeholder Panel */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotiOpen((prev) => !prev);
              setQuickOpen(false);
            }}
            aria-label={vi.topbar.notifications}
            className="rounded-md border border-border-subtle p-1.5 text-text-secondary hover:bg-subtle hover:text-text-primary"
          >
            <Bell className="h-4 w-4" />
          </button>

          {notiOpen && (
            <div
              role="region"
              aria-label={vi.notifications.title}
              className="absolute right-0 mt-1.5 w-72 rounded-lg border border-border-subtle bg-surface p-3 shadow-lg"
            >
              <p className="text-xs font-semibold text-text-primary">
                {vi.notifications.title}
              </p>
              <p className="mt-1 text-xs font-medium text-text-secondary">
                {vi.notifications.placeholderTitle}
              </p>
              <p className="mt-1 text-xs text-text-muted">
                {vi.notifications.placeholderDescription}
              </p>
            </div>
          )}
        </div>

        <Link
          to="/settings/account"
          className="hidden rounded-md px-2 py-1 text-xs font-medium text-text-secondary hover:bg-subtle hover:text-text-primary sm:inline-block"
        >
          {username}
        </Link>

        <button
          type="button"
          onClick={onLogout}
          aria-label={vi.app.logout}
          className="flex items-center gap-1 rounded-md border border-border-strong px-2.5 py-1.5 text-xs font-medium text-text-primary hover:bg-subtle"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{vi.app.logout}</span>
        </button>
      </div>
    </header>
  );
}
