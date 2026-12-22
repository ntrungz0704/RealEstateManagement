let currentPayload = null;
let currentReview = null;
let currentIdempotencyKey = "";
let lastPropertyUrl = "";

const el = (id) => document.getElementById(id);

function setState(label, cssClass) {
  const badge = el("stateBadge");
  badge.textContent = label;
  badge.className = `badge ${cssClass}`;
}

function showError(msg) {
  setState("Lỗi", "badge-err");
  el("errorBox").textContent = msg;
  el("errorBox").classList.remove("hidden");
}

function clearMessages() {
  el("errorBox").classList.add("hidden");
  el("warnBox").classList.add("hidden");
  el("resultBox").classList.add("hidden");
  el("btnOpenProperty").classList.add("hidden");
  el("errTitle").classList.add("hidden");
}

function renderAuthState(authenticated, user) {
  if (authenticated) {
    el("authForm").classList.add("hidden");
    el("authConnected").classList.remove("hidden");
    el("authConnected").style.display = "flex";
    el("authUserLabel").textContent = `Đã kết nối CRM (${user?.username ?? "admin"})`;
  } else {
    el("authConnected").classList.add("hidden");
    el("authConnected").style.display = "none";
    el("authForm").classList.remove("hidden");
  }
}

chrome.runtime.sendMessage({ type: "EXTENSION_AUTH_STATUS" }, (res) => {
  renderAuthState(Boolean(res?.authenticated), res?.user ?? null);
});

el("btnLogin").addEventListener("click", () => {
  clearMessages();
  const username = el("loginUser").value.trim();
  const password = el("loginPass").value;
  if (!username || !password) {
    showError("Vui lòng nhập tài khoản và mật khẩu CRM.");
    return;
  }
  setState("Đang xác thực", "badge-working");
  chrome.runtime.sendMessage({ type: "EXTENSION_LOGIN", username, password }, (res) => {
    if (!res?.ok) {
      showError(res?.error ?? "Đăng nhập Extension thất bại.");
      return;
    }
    el("loginPass").value = "";
    renderAuthState(true, res.user);
    setState("Sẵn sàng", "badge-ready");
  });
});

el("btnLogout").addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "EXTENSION_LOGOUT" }, () => {
    renderAuthState(false, null);
    setState("Sẵn sàng", "badge-ready");
  });
});

// Detect current website on popup open (no scraping until user clicks Extract)
(async function detectActiveTab() {
  setState("Đang nhận diện", "badge-working");
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.url) {
      el("siteInfo").textContent = "Không xác định được URL trang hiện tại.";
      setState("Sẵn sàng", "badge-ready");
      return;
    }
    const u = new URL(tab.url);
    const host = u.hostname.toLowerCase().trim().replace(/\.+$/, "");
    const supported =
      u.protocol === "https:" &&
      (host === "nhatot.com" ||
        host.endsWith(".nhatot.com") ||
        host === "nha.chotot.com" ||
        host === "batdongsan.com.vn" ||
        host.endsWith(".batdongsan.com.vn"));
    el("siteInfo").textContent = supported
      ? `Website được hỗ trợ: ${host}. Nhấn nút bên dưới để trích xuất.`
      : `Trang hiện tại (${host}) chưa nằm trong danh sách hỗ trợ (nhatot.com, batdongsan.com.vn).`;
    setState("Sẵn sàng", "badge-ready");
  } catch {
    el("siteInfo").textContent = "Sẵn sàng trích xuất khi bạn nhấn nút bên dưới.";
    setState("Sẵn sàng", "badge-ready");
  }
})();

el("btnExtract").addEventListener("click", async () => {
  clearMessages();
  el("previewBox").classList.add("hidden");
  el("confirmBox").classList.add("hidden");
  setState("Đang trích xuất", "badge-working");
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) {
      showError("Không xác định được tab hiện tại.");
      return;
    }

    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["adapters.js"],
    });

    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => window.__REM_EXTRACT_LISTING__(),
    });

    if (!result || !result.supported) {
      showError(result?.error ?? "Trang này không được hỗ trợ.");
      return;
    }

    currentPayload = result;
    el("adapterBadge").textContent = `Nguồn: ${result.adapterName} | Mã tin: ${result.extracted.sourceListingId ?? "Chưa rõ"}`;
    el("fTitle").value = result.extracted.title ?? "";
    el("fPrice").value = result.extracted.priceRaw ?? "";
    el("fArea").value = result.extracted.areaRaw ?? "";
    el("fAddress").value = result.extracted.addressRaw ?? "";
    el("fTx").value = result.extracted.transactionTypeRaw ?? "";
    el("fPropType").value = result.extracted.propertyTypeRaw ?? "";
    el("fDesc").value = result.extracted.description ?? "";
    el("fImgCount").value = `${result.extracted.imageUrls?.length ?? 0} ảnh (chưa xác minh quyền)`;

    if (result.warnings?.length) {
      el("warnBox").textContent = `Cảnh báo thiếu trường: ${result.warnings.join(" • ")}`;
      el("warnBox").classList.remove("hidden");
    }

    el("previewBox").classList.remove("hidden");
    setState("Cần kiểm tra", "badge-review");
  } catch (err) {
    showError(
      err instanceof Error
        ? err.message
        : "Không thể trích xuất dữ liệu từ trang hiện tại.",
    );
  }
});

el("btnSend").addEventListener("click", () => {
  if (!currentPayload) return;
  clearMessages();

  const titleVal = el("fTitle").value.trim();
  if (!titleVal) {
    el("errTitle").textContent = "Tiêu đề là bắt buộc trước khi gửi kiểm tra trùng.";
    el("errTitle").classList.remove("hidden");
    setState("Cần kiểm tra", "badge-review");
    return;
  }

  setState("Đang gửi", "badge-working");
  const payload = {
    sourceUrl: currentPayload.sourceUrl,
    adapterId: currentPayload.adapterId,
    adapterName: currentPayload.adapterName,
    extracted: {
      ...currentPayload.extracted,
      title: titleVal,
      priceRaw: el("fPrice").value.trim() || null,
      areaRaw: el("fArea").value.trim() || null,
      addressRaw: el("fAddress").value.trim() || null,
      transactionTypeRaw: el("fTx").value.trim() || null,
      propertyTypeRaw: el("fPropType").value.trim() || null,
      description: el("fDesc").value.trim() || null,
    },
  };

  chrome.runtime.sendMessage(
    { type: "EXTENSION_INGEST", payload },
    (response) => {
      if (!response?.ok) {
        showError(response?.error ?? "Gửi dữ liệu về backend thất bại.");
        return;
      }
      const dup = response.data?.duplicate;
      currentReview = response.data;
      currentIdempotencyKey = `ext-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      setState("Cần xác nhận", "badge-review");
      el("resultBox").textContent =
        `Đã gửi chờ kiểm tra — Cần xác nhận. Trạng thái trùng lặp (TQ-01): ${dup?.classification ?? "LOW"} — ${dup?.reason ?? ""}`;
      el("resultBox").classList.remove("hidden");

      el("dupSummary").textContent = dup?.candidate
        ? `Phát hiện BĐS tương đồng: ${dup.candidate.code} — ${dup.candidate.title}`
        : "Không phát hiện BĐS trùng lặp. Bạn có thể xác nhận tạo mới.";
      if (dup?.candidate) {
        el("btnConfirmLink").textContent = `2b. Liên kết với ${dup.candidate.code} (không ghi đè)`;
        el("btnConfirmLink").classList.remove("hidden");
      } else {
        el("btnConfirmLink").classList.add("hidden");
      }
      el("confirmBox").classList.remove("hidden");
    },
  );
});

el("btnConfirmCreate").addEventListener("click", () => {
  if (!currentReview) return;
  clearMessages();
  setState("Đang lưu", "badge-working");
  const norm = currentReview.normalized ?? {};
  const payload = {
    sourceUrl: currentReview.finalUrl,
    title: el("fTitle").value.trim() || norm.title || "Tin đăng chưa có tiêu đề",
    transactionType: norm.transactionType === "RENT" ? "RENT" : "SALE",
    propertyTypeCode: norm.propertyTypeCode || "TOWNHOUSE",
    priceVnd: norm.priceVnd ?? null,
    areaSqm: norm.areaSqm ?? null,
    province: norm.province ?? null,
    district: norm.district ?? null,
    ward: norm.ward ?? null,
    fullAddress: el("fAddress").value.trim() || norm.fullAddress || null,
    notes: el("fDesc").value.trim() || norm.notes || null,
    rawExtracted: currentReview.extracted ?? null,
    approvedImageUrls: norm.imageUrls ?? [],
    idempotencyKey: currentIdempotencyKey,
  };
  chrome.runtime.sendMessage(
    { type: "EXTENSION_CONFIRM_CREATE", payload },
    (res) => {
      if (!res?.ok) {
        showError(res?.error ?? "Không thể hoàn tất tạo bất động sản.");
        return;
      }
      setState("Đã gửi", "badge-done");
      lastPropertyUrl = `http://localhost:5173/properties/${res.data.propertyId}`;
      el("resultBox").textContent = `Đã tạo bất động sản ${res.data.propertyCode} thành công!`;
      el("resultBox").classList.remove("hidden");
      el("btnOpenProperty").classList.remove("hidden");
      el("confirmBox").classList.add("hidden");
    },
  );
});

el("btnConfirmLink").addEventListener("click", () => {
  if (!currentReview?.duplicate?.candidate) return;
  clearMessages();
  setState("Đang liên kết", "badge-working");
  const candidate = currentReview.duplicate.candidate;
  const payload = {
    sourceUrl: currentReview.finalUrl,
    propertyId: candidate.propertyId,
    rawExtracted: currentReview.extracted ?? null,
    normalizedPayload: currentReview.normalized ?? null,
    approvedImageUrls: currentReview.normalized?.imageUrls ?? [],
    idempotencyKey: currentIdempotencyKey,
  };
  chrome.runtime.sendMessage(
    { type: "EXTENSION_CONFIRM_LINK", payload },
    (res) => {
      if (!res?.ok) {
        showError(res?.error ?? "Không thể liên kết bất động sản.");
        return;
      }
      setState("Đã gửi", "badge-done");
      lastPropertyUrl = `http://localhost:5173/properties/${res.data.propertyId}`;
      el("resultBox").textContent = `Đã liên kết nguồn với bất động sản ${candidate.code} (không ghi đè dữ liệu hiện có)!`;
      el("resultBox").classList.remove("hidden");
      el("btnOpenProperty").classList.remove("hidden");
      el("confirmBox").classList.add("hidden");
    },
  );
});

el("btnOpenProperty").addEventListener("click", () => {
  if (lastPropertyUrl) {
    chrome.tabs.create({ url: lastPropertyUrl });
  }
});
