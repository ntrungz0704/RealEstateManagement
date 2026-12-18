import { useState, type FormEvent } from "react";
import { PageContainer } from "../../components/layout/PageContainer";
import { changePassword, type AuthUser } from "../auth/auth.api";

interface AccountSettingsPageProps {
  user: AuthUser;
  onSessionExpired: () => void;
}

export function AccountSettingsPage({
  user,
  onSessionExpired,
}: AccountSettingsPageProps) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwMessage, setPwMessage] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSubmitting, setPwSubmitting] = useState(false);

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
        onSessionExpired();
      } else {
        setPwError(msg);
      }
    } finally {
      setPwSubmitting(false);
    }
  }

  return (
    <PageContainer>
      <div className="max-w-xl rounded-lg border border-border-subtle bg-surface p-6 shadow-sm">
        <p className="text-xs font-medium uppercase tracking-wider text-text-muted">
          SET-003
        </p>
        <h1 className="mt-1 text-xl font-semibold text-text-primary">
          Tài khoản &amp; Bảo mật ({user.username})
        </h1>

        <section className="mt-5 border-t border-border-subtle pt-4">
          <h2 className="text-sm font-semibold text-text-primary">
            Đổi mật khẩu tài khoản
          </h2>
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
    </PageContainer>
  );
}
