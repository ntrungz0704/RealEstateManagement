const DEFAULT_BACKEND_ORIGIN = "http://127.0.0.1:3001";

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== "object") return false;

  if (message.type === "EXTENSION_INGEST") {
    const origin =
      typeof message.backendOrigin === "string" &&
      (message.backendOrigin.startsWith("http://127.0.0.1:") ||
        message.backendOrigin.startsWith("http://localhost:"))
        ? message.backendOrigin
        : DEFAULT_BACKEND_ORIGIN;

    fetch(`${origin}/api/v1/collection/extension-ingest`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(message.payload),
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
    return true;
  }

  return false;
});
