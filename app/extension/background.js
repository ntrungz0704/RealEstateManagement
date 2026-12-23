const DEFAULT_BACKEND_ORIGIN = "http://localhost:3001";
const ALLOWED_BACKEND_ORIGINS = new Set([
  "http://localhost:3001",
  "http://127.0.0.1:3001",
]);
const SESSION_KEY = "rem_ext_session";
const SCAN_MEMORY_KEY = "rem_scan_memory_v1";

async function loadScanMemory() {
  if (!chrome.storage?.local) return {};
  const data = await chrome.storage.local.get(SCAN_MEMORY_KEY);
  return data?.[SCAN_MEMORY_KEY] && typeof data[SCAN_MEMORY_KEY] === "object"
    ? data[SCAN_MEMORY_KEY]
    : {};
}

async function saveScanMemory(mem) {
  if (!chrome.storage?.local) return;
  // Keep latest 50,000 entries to stay well within storage limits
  const entries = Object.entries(mem);
  const trimmed =
    entries.length > 50000
      ? Object.fromEntries(entries.slice(entries.length - 50000))
      : mem;
  await chrome.storage.local.set({ [SCAN_MEMORY_KEY]: trimmed });
}

function computeListingFingerprint(item) {
  return [
    (item.title ?? "").trim().toLowerCase(),
    item.priceVnd ?? "",
    item.areaSqm ?? "",
    (item.fullAddress ?? "").trim().toLowerCase(),
  ].join("|");
}

const l3Job = {
  running: false,
  stopRequested: false,
  currentPage: 0,
  maxPages: 0,
  statusText: "",
  items: [],
};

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
          fileName: `RealEstate_L3_Batch_${new Date().toISOString().slice(0, 10)}_${message.items.length}tin.xlsx`,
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

  if (message.type === "L3_GET_STATE") {
    sendResponse({
      ok: true,
      state: {
        running: l3Job.running,
        currentPage: l3Job.currentPage,
        maxPages: l3Job.maxPages,
        statusText: l3Job.statusText,
        itemsCount: l3Job.items.length,
        items: l3Job.running ? [] : l3Job.items,
      },
    });
    return true;
  }

  if (message.type === "L3_STOP") {
    l3Job.stopRequested = true;
    l3Job.statusText = "Đang dừng theo yêu cầu người dùng...";
    sendResponse({ ok: true });
    return true;
  }

  if (message.type === "SCAN_MEMORY_STATS") {
    loadScanMemory()
      .then((mem) => sendResponse({ ok: true, count: Object.keys(mem).length }))
      .catch(() => sendResponse({ ok: true, count: 0 }));
    return true;
  }

  if (message.type === "SCAN_MEMORY_CLEAR") {
    chrome.storage.local
      .remove(SCAN_MEMORY_KEY)
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (message.type === "L3_START") {
    if (l3Job.running) {
      sendResponse({ ok: false, error: "Đang có tiến trình quét chạy." });
      return true;
    }
    void runL3BackgroundJob(
      message.tabId,
      message.maxPages,
      message.startUrl,
      message.deltaOnly !== false,
    );
    sendResponse({ ok: true });
    return true;
  }

  return false;
});

function waitTabComplete(tabId, timeoutMs = 15000) {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      chrome.tabs.onUpdated.removeListener(listener);
      resolve();
    };
    const listener = (id, info) => {
      if (id === tabId && info.status === "complete") {
        setTimeout(finish, 1500);
      }
    };
    chrome.tabs.onUpdated.addListener(listener);
    setTimeout(finish, timeoutMs);
  });
}

async function runL3BackgroundJob(tabId, _maxPagesInput, startUrl, deltaOnly = true) {
  l3Job.running = true;
  l3Job.stopRequested = false;
  l3Job.currentPage = 0;
  l3Job.maxPages = 0;
  l3Job.items = [];
  const seenKeys = new Set();
  const scanMemory = await loadScanMemory();
  let skippedUnchanged = 0;
  let updatedCount = 0;

  try {
    if (typeof startUrl === "string" && startUrl.startsWith("https://")) {
      l3Job.statusText = `Đang mở chuyên mục ${startUrl}...`;
      await chrome.tabs.update(tabId, { url: startUrl });
      await waitTabComplete(tabId);
    }

    let lastErrorText = "";
    let autoRedirected = false;
    let consecutiveAllOldPages = 0;

    for (let page = 1; !l3Job.stopRequested; page++) {
      l3Job.currentPage = page;
      l3Job.statusText = `Đang quét trang ${page} — Đã gom ${l3Job.items.length} tin (chạy ngầm, bấm Dừng để xuất ngay)...`;

      await chrome.scripting.executeScript({
        target: { tabId },
        files: ["adapters.js"],
      });
      let [{ result }] = await chrome.scripting.executeScript({
        target: { tabId },
        func: () => window.__REM_EXTRACT_LISTING_PAGE__(40),
      });

      // Auto-discover listing hub if user clicked Scan on a homepage / news portal (e.g., cafeland.vn -> nhadat.cafeland.vn)
      if (page === 1 && !autoRedirected && (!result || !result.supported || (result.items?.length ?? 0) === 0)) {
        const [{ result: hubUrl }] = await chrome.scripting.executeScript({
          target: { tabId },
          func: () => window.__REM_FIND_LISTING_HUB_URL__(),
        });
        if (hubUrl) {
          autoRedirected = true;
          l3Job.statusText = `Phát hiện trang chủ/tin tức — tự chuyển sang mục Nhà Đất (${hubUrl})...`;
          await chrome.tabs.update(tabId, { url: hubUrl });
          await waitTabComplete(tabId);
          await chrome.scripting.executeScript({
            target: { tabId },
            files: ["adapters.js"],
          });
          [{ result }] = await chrome.scripting.executeScript({
            target: { tabId },
            func: () => window.__REM_EXTRACT_LISTING_PAGE__(40),
          });
        }
      }

      if (!result || !result.supported) {
        lastErrorText = result?.error ?? "Trang không hỗ trợ quét L3.";
        break;
      }

      let added = 0;
      for (const item of result.items ?? []) {
        const key = item.sourceListingId
          ? `${item.sourceWebsite}:${item.sourceListingId}`
          : item.sourceUrl;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        const fp = computeListingFingerprint(item);
        const prev = scanMemory[key];
        if (deltaOnly && prev && prev.fp === fp) {
          skippedUnchanged += 1;
          continue;
        }
        const isUpdated = Boolean(prev && prev.fp !== fp);
        if (isUpdated) {
          updatedCount += 1;
          item.notes = `[CẬP NHẬT] ${item.notes ?? ""}`.trim();
        }
        scanMemory[key] = { fp, at: Date.now() };
        l3Job.items.push(item);
        added += 1;
      }

      if ((result.items?.length ?? 0) === 0 || l3Job.stopRequested) break;
      if (added === 0) {
        consecutiveAllOldPages += 1;
        if (deltaOnly && consecutiveAllOldPages >= 3) break;
      } else {
        consecutiveAllOldPages = 0;
      }

      const [{ result: nextUrl }] = await chrome.scripting.executeScript({
        target: { tabId },
        func: () => window.__REM_FIND_NEXT_PAGE_URL__(),
      });
      if (!nextUrl) break;

      l3Job.statusText = `Xong trang ${page} (tổng ${l3Job.items.length} tin). Chờ 2.5s rồi sang trang ${page + 1}...`;
      await new Promise((r) => setTimeout(r, 2500));
      if (l3Job.stopRequested) break;

      await chrome.tabs.update(tabId, { url: nextUrl });
      await waitTabComplete(tabId);
    }
    await saveScanMemory(scanMemory);
    if (l3Job.items.length > 0) {
      const extra = [
        updatedCount > 0 ? `${updatedCount} tin cập nhật` : null,
        skippedUnchanged > 0 ? `bỏ qua ${skippedUnchanged} tin cũ chưa đổi` : null,
      ]
        .filter(Boolean)
        .join(", ");
      l3Job.statusText = `Hoàn tất: ${l3Job.items.length} tin (${l3Job.currentPage} trang${extra ? ` • ${extra}` : ""}). Bấm "Xuất Excel (.xlsx)" bên dưới!`;
    } else if (skippedUnchanged > 0) {
      l3Job.statusText = `Đã dừng tự động: toàn bộ ${skippedUnchanged} tin trên trang đều đã quét trước đó và chưa có thay đổi mới!`;
    } else {
      l3Job.statusText = lastErrorText || "Không tìm thấy tin rao BĐS nào trên trang này. Hãy mở trang danh sách mua bán BĐS rồi bấm Quét lại.";
    }
  } catch (err) {
    l3Job.statusText = `Lỗi L3: ${err instanceof Error ? err.message : "Không thể tiếp tục"}`;
  } finally {
    l3Job.running = false;
  }
}
