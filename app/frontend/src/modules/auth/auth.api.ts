export interface AuthUser {
  id: string;
  username: string;
  lastLoginAt: string | null;
}

export interface AuthStatusResponse {
  isInitialized: boolean;
  authenticated: boolean;
  user?: AuthUser;
}

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "";

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const hasBody = init?.body !== undefined && !(init.body instanceof FormData);
  const res = await fetch(`${API_BASE}${url}`, {
    ...init,
    credentials: "include",
    headers: {
      ...(hasBody ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });

  const rawText = await res.text();
  let payload: { data?: T; error?: { message?: string } } = {};
  if (rawText.trim().length > 0) {
    try {
      payload = JSON.parse(rawText) as {
        data?: T;
        error?: { message?: string };
      };
    } catch {
      if (!res.ok) {
        throw new Error(
          `Không thể kết nối tới máy chủ backend (HTTP ${res.status}). Vui lòng thử tải lại trang.`,
        );
      }
      throw new Error("Phản hồi từ máy chủ không đúng định dạng JSON.");
    }
  }
  if (!res.ok) {
    throw new Error(
      payload.error?.message ??
        `Không thể kết nối tới máy chủ backend (HTTP ${res.status}). Vui lòng thử tải lại trang.`,
    );
  }
  return payload.data as T;
}

export function getAuthStatus(): Promise<AuthStatusResponse> {
  return requestJson<AuthStatusResponse>("/api/v1/auth/status");
}

export function setupAccount(
  username: string,
  password: string,
): Promise<{ user: AuthUser }> {
  return requestJson<{ user: AuthUser }>("/api/v1/auth/setup", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
}

export function loginAccount(
  username: string,
  password: string,
): Promise<{ user: AuthUser }> {
  return requestJson<{ user: AuthUser }>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
}

export function logoutAccount(): Promise<{ loggedOut: boolean }> {
  return requestJson<{ loggedOut: boolean }>("/api/v1/auth/logout", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<{ updated: boolean }> {
  return requestJson<{ updated: boolean }>("/api/v1/auth/password", {
    method: "PUT",
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}
