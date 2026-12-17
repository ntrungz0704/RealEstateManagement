import { useState, type FormEvent } from "react";
import { loginAccount, setupAccount, type AuthUser } from "./auth.api";

interface AuthPageProps {
  mode: "setup" | "login";
  sessionExpiredMessage?: string | null;
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthPage({
  mode,
  sessionExpiredMessage,
  onAuthenticated,
}: AuthPageProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSetup = mode === "setup";

  async function handleSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);

    if (isSetup && password !== confirmPassword) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }

    setSubmitting(true);
    try {
      const res = isSetup
        ? await setupAccount(username.trim(), password)
        : await loginAccount(username.trim(), password);
      onAuthenticated(res.user);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Đã xảy ra lỗi xác thực.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-6 text-text-primary">
      <div className="w-full max-w-md rounded-lg border border-border-subtle bg-surface p-6 shadow-sm">
        <p className="text-xs font-medium uppercase tracking-wider text-text-muted">
          Real Estate CRM &amp; Property Source Management
        </p>
        <h1 className="mt-1 text-xl font-semibold">
          {isSetup ? "Thiết lập tài khoản quản lý" : "Đăng nhập hệ thống"}
        </h1>
        <p className="mt-1 text-sm text-text-secondary">
          {isSetup
            ? "Tạo tài khoản quản lý duy nhất (Single-user) cho ứng dụng cục bộ."
            : "Nhập tài khoản quản lý để truy cập dữ liệu nội bộ."}
        </p>

        {sessionExpiredMessage && (
          <div
            role="status"
            className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
          >
            {sessionExpiredMessage}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="auth-username"
              className="block text-sm font-medium text-text-primary"
            >
              Tên đăng nhập <span className="text-red-600">*</span>
            </label>
            <input
              id="auth-username"
              type="text"
              autoComplete="username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={submitting}
              className="mt-1 w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 disabled:opacity-50"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-sm font-medium text-text-primary"
            >
              Mật khẩu <span className="text-red-600">*</span>
            </label>
            <input
              id="auth-password"
              type="password"
              autoComplete={isSetup ? "new-password" : "current-password"}
              required
              minLength={isSetup ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
              className="mt-1 w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 disabled:opacity-50"
            />
            {isSetup && (
              <p className="mt-1 text-xs text-text-muted">Tối thiểu 8 ký tự.</p>
            )}
          </div>

          {isSetup && (
            <div>
              <label
                htmlFor="auth-confirm-password"
                className="block text-sm font-medium text-text-primary"
              >
                Xác nhận mật khẩu <span className="text-red-600">*</span>
              </label>
              <input
                id="auth-confirm-password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={submitting}
                className="mt-1 w-full rounded-md border border-border-strong bg-surface px-3 py-2 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 disabled:opacity-50"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover focus:outline-none focus:ring-2 focus:ring-accent/40 disabled:opacity-50"
          >
            {submitting
              ? "Đang xử lý..."
              : isSetup
                ? "Tạo tài khoản & Đăng nhập"
                : "Đăng nhập"}
          </button>
        </form>
      </div>
    </main>
  );
}
