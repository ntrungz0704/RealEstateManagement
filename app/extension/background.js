const DEFAULT_BACKEND_ORIGIN = "http://127.0.0.1:3001";
const ALLOWED_BACKEND_ORIGINS = new Set([
  "http://127.0.0.1:3001",
  "http://localhost:3001",
]);

function postLocalBackend(path, backendOrigin, payload, sendResponse) {
  const origin =
    typeof backendOrigin === "string" &&
    ALLOWED_BACKEND_ORIGINS.has(backendOrigin)
      ? backendOrigin
      : DEFAULT_BACKEND_ORIGIN;

  fetch(`${origin}${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })
    .then(async (res) => {
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        sendResponse({
          ok: false,
          status: res.status,
          error:
            data?.error?.message ??
            (res.status === 401
              ? "Chưa đăng nhập RealEstate CRM (hãy đăng nhập tại http://localhost:5173 trước)."
              : `Lỗi máy chủ cục bộ (HTTP ${res.status}).`),
        });
        return;
      }
      sendResponse({ ok: true, data: data.data });
    })
    .catch(() => {
      sendResponse({
        ok: false,
        error:
          "Không thể kết nối tới backend cục bộ (http://127.0.0.1:3001). Hãy kiểm tra server đang chạy.",
      });
    });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== "object") return false;

  if (message.type === "EXTENSION_INGEST") {
    postLocalBackend(
      "/api/v1/collection/extension-ingest",
      message.backendOrigin,
      message.payload,
      sendResponse,
    );
    return true;
  }

  if (message.type === "EXTENSION_CONFIRM_CREATE") {
    postLocalBackend(
      "/api/v1/collection/confirm-create",
      message.backendOrigin,
      message.payload,
      sendResponse,
    );
    return true;
  }

  if (message.type === "EXTENSION_CONFIRM_LINK") {
    postLocalBackend(
      "/api/v1/collection/confirm-link",
      message.backendOrigin,
      message.payload,
      sendResponse,
    );
    return true;
  }

  return false;
});
