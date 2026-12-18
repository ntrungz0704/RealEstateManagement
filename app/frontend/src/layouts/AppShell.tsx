import { useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
import { GlobalSearchModal } from "../components/GlobalSearchModal";
import type { AuthUser } from "../modules/auth/auth.api";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

interface AppShellProps {
  user: AuthUser;
  onLogout: () => void;
  onSessionExpired: () => void;
}

export function AppShell({ user, onLogout, onSessionExpired }: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    function handleShortcut(e: KeyboardEvent): void {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  return (
    <div className="flex min-h-screen bg-canvas text-text-primary">
      <Sidebar
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          username={user.username}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenGlobalSearch={() => setSearchOpen(true)}
          onLogout={onLogout}
        />

        <main className="flex-1 px-4 py-5 sm:px-6 sm:py-6">
          <Outlet />
        </main>
      </div>

      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onUnauthorized={onSessionExpired}
      />
    </div>
  );
}
