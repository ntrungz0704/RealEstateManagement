import { useEffect, useState, type FormEvent } from "react";
import {
  changePassword,
  getAuthStatus,
  logoutAccount,
  type AuthUser,
} from "./modules/auth/auth.api";
import { AuthPage } from "./modules/auth/AuthPage";

export function App() {
  const [loading, setLoading] = useState(true);
  const [isInitialized, setIsInitialized] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sessionMsg, setSessionMsg] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwMessage, setPwMessage] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSubmitting, setPwSubmitting] = useState(false);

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

  async function handleChangePassword(e: FormEvent): Promise<void> {
    e.preventDefault();
    setPwError(null);
    setPwMessage(null);
    setPwSubmitting(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setPwMessage("Đổi mật khẩu thành công.");
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Không thể đổi mật khẩu.";
      if (msg.includes("đăng nhập")) {
        setUser(null);
        setSessionMsg("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
      } else {
        setPwError(msg);
      }
    } finally {
      setPwSubmitting(false);
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas p-8 text-text-muted">
        Đang kiểm tra trạng thái xác thực...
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
    <main className="min-h-screen bg-canvas p-8 text-text-primary">
      <div className="mx-auto max-w-xl rounded-lg border border-border-subtle bg-surface p-6 shadow-sm">
        <div className="flex items-center justify-between border-b border-border-subtle pb-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-text-muted">
              PBI-001 — Single-user Authentication
            </p>
            <h1 className="mt-1 text-lg font-semibold">
              Xin chào, {user.username}
            </h1>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-md border border-border-strong px-3 py-1.5 text-sm font-medium text-text-primary hover:bg-subtle"
          >
            Đăng xuất
          </button>
        </div>

        <section className="mt-5">
          <h2 className="text-sm font-semibold">Đổi mật khẩu tài khoản</h2>
          {pwMessage && (
            <p role="status" className="mt-2 text-sm text-green-700">
              {pwMessage}
            </p>
          )}
          {pwError && (
            <p role="alert" className="mt-2 text-sm text-red-700">
              {pwError}
            </p>
          )}
          <form onSubmit={handleChangePassword} className="mt-3 space-y-3">
            <div>
              <label
                htmlFor="cur-pw"
                className="block text-sm text-text-secondary"
              >
                Mật khẩu hiện tại
              </label>
              <input
                id="cur-pw"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                disabled={pwSubmitting}
                className="mt-1 w-full rounded-md border border-border-strong px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="new-pw"
                className="block text-sm text-text-secondary"
              >
                Mật khẩu mới (tối thiểu 8 ký tự)
              </label>
              <input
                id="new-pw"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={pwSubmitting}
                className="mt-1 w-full rounded-md border border-border-strong px-3 py-1.5 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={pwSubmitting}
              className="rounded-md bg-accent px-4 py-1.5 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-50"
            >
              {pwSubmitting ? "Đang cập nhật..." : "Cập nhật mật khẩu"}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
