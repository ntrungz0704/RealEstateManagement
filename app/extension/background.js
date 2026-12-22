const DEFAULT_BACKEND_ORIGIN = "http://localhost:3001";
const ALLOWED_BACKEND_ORIGINS = new Set([
  "http://localhost:3001",
  "http://127.0.0.1:3001",
]);
const SESSION_KEY = "rem_ext_session";

function resolveOrigin(backendOrigin) {
  return typeof backendOrigin === "string" &&
    ALLOWED_BACKEND_ORIGINS.has(backendOrigin)
    ? backendOrigin
    : DEFAULT_BACKEND_ORIGIN;
}

async function getSession() {
  if (!chrome.storage?.session) return null;
  const data = await chrome.storage.session.get(SESSION_KEY);
  return data?.[SESSION_KEY] ?? null;
}

async function setSession(session) {
  if (!chrome.storage?.session) return;
  await chrome.storage.session.set({ [SESSION_KEY]: session });
}

async function clearSession() {
  if (!chrome.storage?.session) return;
  await chrome.storage.session.remove(SESSION_KEY);
}

async function postAuthedBackend(path, backendOrigin, payload, sendResponse) {
  const origin = resolveOrigin(backendOrigin);
  const session = await getSession();
  if (!session?.token) {
    sendResponse({
      ok: false,
      status: 401,
      error: "Chưa đăng nhập Extension. Vui lòng đăng nhập tài khoản CRM ở trên.",
    });
    return;
  }

  try {
    const res = await fetch(`${origin}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (res.status === 401) {
      await clearSession();
      sendResponse({
        ok: false,
        status: 401,
        error: "Phiên đăng nhập Extension đã hết hạn. Vui lòng đăng nhập lại.",
      });
      return;
    }
    if (!res.ok || !data?.ok) {
      sendResponse({
        ok: false,
        status: res.status,
        error: data?.error?.message ?? `Lỗi máy chủ cục bộ (HTTP ${res.status}).`,
      });
      return;
    }
    sendResponse({ ok: true, data: data.data });
  } catch {
    sendResponse({
      ok: false,
      error: `Không thể kết nối tới backend cục bộ (${origin}). Hãy kiểm tra server đang chạy.`,
    });
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== "object") return false;

  if (message.type === "EXTENSION_AUTH_STATUS") {
    getSession()
      .then((s) => sendResponse({ ok: true, authenticated: Boolean(s?.token), user: s?.user ?? null }))
      .catch(() => sendResponse({ ok: true, authenticated: false, user: null }));
    return true;
  }

  if (message.type === "EXTENSION_LOGIN") {
    const origin = resolveOrigin(message.backendOrigin);
    fetch(`${origin}/api/v1/auth/extension-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: message.username,
        password: message.password,
      }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok || !data?.data?.token) {
          sendResponse({
            ok: false,
            status: res.status,
            error: data?.error?.message ?? `Đăng nhập thất bại (HTTP ${res.status}).`,
          });
          return;
        }
        await setSession({
          token: data.data.token,
          user: data.data.user,
          expiresAt: data.data.expiresAt,
        });
        sendResponse({ ok: true, user: data.data.user });
      })
      .catch(() => {
        sendResponse({
          ok: false,
          error: `Không thể kết nối tới backend cục bộ (${origin}).`,
        });
      });
    return true;
  }

  if (message.type === "EXTENSION_LOGOUT") {
    const origin = resolveOrigin(message.backendOrigin);
    getSession()
      .then(async (s) => {
        if (s?.token) {
          await fetch(`${origin}/api/v1/auth/logout`, {
            method: "POST",
            headers: { Authorization: `Bearer ${s.token}` },
          }).catch(() => undefined);
        }
        await clearSession();
        sendResponse({ ok: true });
      })
      .catch(() => sendResponse({ ok: true }));
    return true;
  }

  if (message.type === "EXTENSION_INGEST") {
    postAuthedBackend("/api/v1/collection/extension-ingest", message.backendOrigin, message.payload, sendResponse);
    return true;
  }

  if (message.type === "EXTENSION_CONFIRM_CREATE") {
    postAuthedBackend("/api/v1/collection/confirm-create", message.backendOrigin, message.payload, sendResponse);
    return true;
  }

  if (message.type === "EXTENSION_CONFIRM_LINK") {
    postAuthedBackend("/api/v1/collection/confirm-link", message.backendOrigin, message.payload, sendResponse);
    return true;
  }

  if (message.type === "EXTENSION_EXPORT_BATCH_XLSX") {
    const origin = resolveOrigin(message.backendOrigin);
    getSession()
      .then(async (session) => {
        if (!session?.token) {
          sendResponse({
            ok: false,
            error: "Chưa đăng nhập Extension. Vui lòng đăng nhập tài khoản CRM ở trên.",
          });
          return;
        }
        const res = await fetch(`${origin}/api/v1/collection/export-batch-xlsx`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify({ items: message.items }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => null);
          sendResponse({
            ok: false,
            error: errData?.error?.message ?? `Xuất Excel thất bại (HTTP ${res.status}).`,
          });
          return;
        }
        const buf = await res.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let binary = "";
        for (let i = 0; i < bytes.byteLength; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        sendResponse({
          ok: true,
          base64: btoa(binary),
          fileName: `RealEstate_L2_Batch_${new Date().toISOString().slice(0, 10)}_${message.items.length}tin.xlsx`,
        });
      })
      .catch(() => {
        sendResponse({
          ok: false,
          error: `Không thể kết nối tới backend cục bộ (${origin}).`,
        });
      });
    return true;
  }

  return false;
});
