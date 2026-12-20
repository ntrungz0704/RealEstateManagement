import {
  Briefcase,
  Building2,
  DatabaseZap,
  Eye,
  FolderKanban,
  LayoutDashboard,
  Settings,
  Star,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { vi } from "./i18n/vi";

export type NavGroupKey = "workspace" | "supply" | "crm" | "system";

export interface NavItemConfig {
  id: string;
  path: string;
  label: string;
  group: NavGroupKey;
  icon: LucideIcon;
  screenId: string;
}

/**
 * Exact 7 MVP Sidebar entries per NAVIGATION.md & SITEMAP.md.
 * Future Scope (Marketing, Transactions, Documents) is strictly excluded.
 */
export const MVP_NAV_ITEMS: NavItemConfig[] = [
  {
    id: "dashboard",
    path: "/",
    label: vi.navItems.dashboard,
    group: "workspace",
    icon: LayoutDashboard,
    screenId: "DASH-001",
  },
  {
    id: "properties",
    path: "/properties",
    label: vi.navItems.properties,
    group: "supply",
    icon: Building2,
    screenId: "PROP-001",
  },
  {
    id: "shortlist",
    path: "/shortlist",
    label: vi.navItems.shortlist,
    group: "supply",
    icon: Star,
    screenId: "SHRT-001",
  },
  {
    id: "collection",
    path: "/collection",
    label: vi.navItems.collection,
    group: "supply",
    icon: DatabaseZap,
    screenId: "COLL-001",
  },
  {
    id: "sources",
    path: "/sources",
    label: vi.navItems.sources,
    group: "supply",
    icon: FolderKanban,
    screenId: "SRC-001",
  },
  {
    id: "customers",
    path: "/customers",
    label: vi.navItems.customers,
    group: "crm",
    icon: Users,
    screenId: "CRM-001",
  },
  {
    id: "viewings",
    path: "/viewings",
    label: "Lịch xem BĐS",
    group: "crm",
    icon: Eye,
    screenId: "VIEW-001",
  },
  {
    id: "deals",
    path: "/deals",
    label: "Giao dịch (Deals)",
    group: "crm",
    icon: Briefcase,
    screenId: "DEAL-001",
  },
  {
    id: "finance",
    path: "/finance",
    label: "Tài chính & Hoa hồng",
    group: "crm",
    icon: Wallet,
    screenId: "FIN-001",
  },
  {
    id: "settings",
    path: "/settings",
    label: vi.navItems.settings,
    group: "system",
    icon: Settings,
    screenId: "SET-001",
  },
];

export interface BreadcrumbSegment {
  label: string;
  path?: string;
}

export function getBreadcrumbsForPath(pathname: string): BreadcrumbSegment[] {
  if (pathname === "/settings/account") {
    return [
      { label: vi.navItems.settings, path: "/settings" },
      { label: vi.navItems.account },
    ];
  }

  if (pathname.startsWith("/deals/") && pathname !== "/deals") {
    return [
      { label: "Giao dịch (Deals)", path: "/deals" },
      { label: "Chi tiết giao dịch" },
    ];
  }

  if (pathname.startsWith("/sources/") && pathname !== "/sources") {
    return [
      { label: vi.navItems.sources, path: "/sources" },
      { label: "Chi tiết nguồn hàng" },
    ];
  }

  const matched = MVP_NAV_ITEMS.find((item) =>
    item.path === "/" ? pathname === "/" : pathname.startsWith(item.path),
  );
  if (matched) {
    return [{ label: matched.label }];
  }
  return [{ label: vi.navItems.dashboard, path: "/" }];
}
