import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./layouts/AppShell";
import {
  getAuthStatus,
  logoutAccount,
  type AuthUser,
} from "./modules/auth/auth.api";
import { AuthPage } from "./modules/auth/AuthPage";
import { PropertyDetailPage } from "./modules/property/PropertyDetailPage";
import { PropertyListPage } from "./modules/property/PropertyListPage";
import { AccountSettingsPage } from "./modules/settings/AccountSettingsPage";
import { SourceDetailPage } from "./modules/source/SourceDetailPage";
import { SourceListPage } from "./modules/source/SourceListPage";
import { ImportWizardPage } from "./modules/import/ImportWizardPage";
import { DuplicateReviewPage } from "./modules/duplicate/DuplicateReviewPage";
import { PlaceholderPage } from "./modules/workspace/PlaceholderPage";
import { vi } from "./shared/i18n/vi";

export function AppRoutes() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: false,
          },
        },
      }),
  );
  const [loading, setLoading] = useState(true);
  const [isInitialized, setIsInitialized] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sessionMsg, setSessionMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getAuthStatus()
      .then((status) => {
        if (!active) return;
        setIsInitialized(status.isInitialized);
        setUser(status.authenticated && status.user ? status.user : null);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (active) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Không thể kết nối backend cục bộ.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout(): Promise<void> {
    await logoutAccount();
    setUser(null);
    setSessionMsg("Bạn đã đăng xuất thành công.");
  }

  function handleSessionExpired(): void {
    setUser(null);
    setSessionMsg("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas p-8 text-text-muted">
        {vi.app.checkingAuth}
      </main>
    );
  }

  if (loadError) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas p-8">
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {loadError}
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <AuthPage
        mode={isInitialized ? "login" : "setup"}
        sessionExpiredMessage={sessionMsg}
        onAuthenticated={(authUser) => {
          setIsInitialized(true);
          setUser(authUser);
          setSessionMsg(null);
        }}
      />
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <Routes>
        <Route
          element={
            <AppShell
              user={user}
              onLogout={handleLogout}
              onSessionExpired={handleSessionExpired}
            />
          }
        >
          <Route
            path="/"
            element={
              <PlaceholderPage
                title={vi.navItems.dashboard}
                screenId="DASH-001"
              />
            }
          />
          <Route
            path="/properties"
            element={
              <PropertyListPage onSessionExpired={handleSessionExpired} />
            }
          />
          <Route
            path="/properties/:id"
            element={
              <PropertyDetailPage onSessionExpired={handleSessionExpired} />
            }
          />
          <Route
            path="/shortlist"
            element={
              <PlaceholderPage
                title={vi.navItems.shortlist}
                screenId="SHRT-001"
              />
            }
          />
          <Route
            path="/collection"
            element={
              <PlaceholderPage
                title={vi.navItems.collection}
                screenId="COLL-001"
              />
            }
          />
          <Route path="/collection/import" element={<ImportWizardPage />} />
          <Route path="/duplicates" element={<DuplicateReviewPage />} />
          <Route path="/import" element={<ImportWizardPage />} />
          <Route
            path="/sources"
            element={<SourceListPage onSessionExpired={handleSessionExpired} />}
          />
          <Route
            path="/sources/:id"
            element={
              <SourceDetailPage onSessionExpired={handleSessionExpired} />
            }
          />
          <Route
            path="/customers"
            element={
              <PlaceholderPage
                title={vi.navItems.customers}
                screenId="CRM-001"
              />
            }
          />
          <Route
            path="/settings"
            element={
              <PlaceholderPage
                title={vi.navItems.settings}
                screenId="SET-001"
                showAccountLink
              />
            }
          />
          <Route
            path="/settings/account"
            element={
              <AccountSettingsPage
                user={user}
                onSessionExpired={handleSessionExpired}
              />
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </QueryClientProvider>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
