import { Bell, ChevronRight, LogOut, Menu, Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { vi } from "../shared/i18n/vi";
import { getBreadcrumbsForPath } from "../shared/navigation";

interface LiveNotiData {
  todayAppointments: number;
  overdueTasks: number;
  upcoming: Array<{ id: string; title: string; scheduledAt: string }>;
  tasks: Array<{ id: string; title: string; dueAt: string | null }>;
}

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
  const [liveNoti, setLiveNoti] = useState<LiveNotiData | null>(null);

  useEffect(() => {
    let active = true;
    const loadNotifications = async () => {
      try {
        const res = await fetch("/api/v1/dashboard/summary", {
          credentials: "include",
        });
        if (!res.ok) return;
        const body = (await res.json()) as {
          data?: {
            kpis?: { todayAppointments?: number; overdueTasks?: number };
            upcomingAppointments?: Array<{
              id: string;
              title: string;
              scheduledAt: string;
            }>;
            pendingTasks?: Array<{
              id: string;
              title: string;
              dueAt: string | null;
            }>;
          };
        };
        if (!active || !body.data) return;
        setLiveNoti({
          todayAppointments: body.data.kpis?.todayAppointments ?? 0,
          overdueTasks: body.data.kpis?.overdueTasks ?? 0,
          upcoming: (body.data.upcomingAppointments ?? []).slice(0, 3),
          tasks: (body.data.pendingTasks ?? []).slice(0, 3),
        });
      } catch {
        // Silent fallback in offline/test environments
      }
    };
    void loadNotifications();
    const interval = setInterval(() => void loadNotifications(), 30_000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const totalAlerts =
    (liveNoti?.todayAppointments ?? 0) + (liveNoti?.overdueTasks ?? 0);

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-2 border-b border-border-subtle bg-surface px-3 py-2 sm:px-5 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:items-center lg:gap-4">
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
                className="flex min-w-0 items-center gap-1.5"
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
        className="hidden h-10 min-w-0 shrink items-center justify-between gap-2 rounded-lg border border-border-strong bg-canvas px-3.5 text-sm text-text-muted transition-colors hover:border-blue-400 hover:bg-white md:flex md:w-56 lg:w-64 xl:w-[320px] 2xl:w-[460px]"
      >
        <span className="flex min-w-0 items-center gap-2.5 overflow-hidden">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <span className="truncate whitespace-nowrap">
            {vi.topbar.searchPlaceholder}
          </span>
        </span>
        <kbd className="shrink-0 rounded border border-border-subtle bg-surface px-2 py-0.5 text-[11px] font-medium text-text-secondary">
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
            className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-accent px-2.5 py-1.5 text-xs font-medium text-white hover:bg-accent-hover"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{vi.topbar.quickActions}</span>
          </button>

          {quickOpen && (
            <div
              role="menu"
              aria-label={vi.topbar.quickActions}
              className="absolute right-0 z-50 mt-1.5 w-60 rounded-lg border border-border-subtle bg-surface p-1.5 shadow-lg"
            >
              <p className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                {vi.quickActions.sectionTitle}
              </p>
              <div className="mt-0.5 flex flex-col gap-0.5 text-xs">
                <Link
                  role="menuitem"
                  to="/properties"
                  onClick={() => setQuickOpen(false)}
                  className="rounded-md px-2.5 py-2 font-medium text-text-primary hover:bg-subtle"
                >
                  {vi.quickActions.addProperty}
                </Link>
                <Link
                  role="menuitem"
                  to="/customers"
                  onClick={() => setQuickOpen(false)}
                  className="rounded-md px-2.5 py-2 font-medium text-text-primary hover:bg-subtle"
                >
                  {vi.quickActions.addCustomer}
                </Link>
                <Link
                  role="menuitem"
                  to="/viewings"
                  onClick={() => setQuickOpen(false)}
                  className="rounded-md px-2.5 py-2 font-medium text-text-primary hover:bg-subtle"
                >
                  {vi.quickActions.logViewing}
                </Link>
                <Link
                  role="menuitem"
                  to="/deals"
                  onClick={() => setQuickOpen(false)}
                  className="rounded-md px-2.5 py-2 font-medium text-text-primary hover:bg-subtle"
                >
                  {vi.quickActions.createDeal}
                </Link>
                <div className="my-1 border-t border-border-subtle" />
                <Link
                  role="menuitem"
                  to="/collection/import"
                  onClick={() => setQuickOpen(false)}
                  className="rounded-md px-2.5 py-2 font-medium text-text-primary hover:bg-subtle"
                >
                  {vi.quickActions.importExcel}
                </Link>
                <Link
                  role="menuitem"
                  to="/collection"
                  onClick={() => setQuickOpen(false)}
                  className="rounded-md px-2.5 py-2 font-medium text-text-primary hover:bg-subtle"
                >
                  {vi.quickActions.crawlUrl}
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Live Notification Bell (polls every 30s) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotiOpen((prev) => !prev);
              setQuickOpen(false);
            }}
            aria-label={vi.topbar.notifications}
            className="relative rounded-md border border-border-subtle p-2 text-text-secondary hover:bg-subtle hover:text-text-primary"
          >
            <Bell className="h-4 w-4" />
            {totalAlerts > 0 && (
              <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                {totalAlerts > 99 ? "99+" : totalAlerts}
              </span>
            )}
          </button>

          {notiOpen && (
            <div
              role="region"
              aria-label={vi.notifications.title}
              className="absolute right-0 mt-2 w-80 rounded-xl border border-border-subtle bg-surface p-3.5 shadow-lg space-y-3"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <p className="text-xs font-semibold text-text-primary">
                  {vi.notifications.title} (Cập nhật trực tiếp)
                </p>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                  Live 30s
                </span>
              </div>

              {totalAlerts === 0 &&
              (liveNoti?.upcoming.length ?? 0) === 0 &&
              (liveNoti?.tasks.length ?? 0) === 0 ? (
                <p className="py-2 text-xs text-text-muted">
                  Hiện không có lịch hẹn hôm nay hoặc công việc quá hạn nào.
                </p>
              ) : (
                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-2">
                    <span className="text-slate-600">Lịch hẹn hôm nay</span>
                    <span className="font-bold text-blue-600">
                      {liveNoti?.todayAppointments ?? 0}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-red-50/70 px-2.5 py-2">
                    <span className="text-red-700">Công việc quá hạn</span>
                    <span className="font-bold text-red-600">
                      {liveNoti?.overdueTasks ?? 0}
                    </span>
                  </div>
                  {(liveNoti?.upcoming ?? []).map((a) => (
                    <Link
                      key={a.id}
                      to="/customers"
                      onClick={() => setNotiOpen(false)}
                      className="block rounded-md border border-slate-100 p-2 hover:bg-slate-50"
                    >
                      <div className="font-medium text-slate-800">{a.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {a.scheduledAt}
                      </div>
                    </Link>
                  ))}
                </div>
              )}

              <div className="border-t border-slate-100 pt-2 text-right">
                <Link
                  to="/"
                  onClick={() => setNotiOpen(false)}
                  className="text-xs font-medium text-blue-600 hover:underline"
                >
                  Xem tổng quan →
                </Link>
              </div>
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
          className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-border-strong px-2.5 py-1.5 text-xs font-medium text-text-primary hover:bg-subtle"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{vi.app.logout}</span>
        </button>
      </div>
    </header>
  );
}
