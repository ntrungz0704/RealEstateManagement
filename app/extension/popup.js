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
    const isDedicated =
      u.protocol === "https:" &&
      (host === "nhatot.com" ||
        host.endsWith(".nhatot.com") ||
        host === "nha.chotot.com" ||
        host === "batdongsan.com.vn" ||
        host.endsWith(".batdongsan.com.vn") ||
        host === "alonhadat.com.vn" ||
        host.endsWith(".alonhadat.com.vn") ||
        host === "mogi.vn" ||
        host.endsWith(".mogi.vn") ||
        host === "homedy.com" ||
        host.endsWith(".homedy.com") ||
        host === "muaban.net" ||
        host.endsWith(".muaban.net"));
    const supported = u.protocol === "https:";
    el("siteInfo").textContent = isDedicated
      ? `Nhận diện chuẩn: ${host} (Adapter chuyên biệt + Universal Auto-Parser).`
      : supported
        ? `Chế độ Tự động nhận diện (Universal Auto-Parser): ${host} — sẵn sàng tự bóc tách!`
        : `Trang hiện tại (${host}) — hãy mở 1 website HTTPS hoặc chọn nhanh sàn BĐS bên dưới.`;

    if (supported && tab.id) {
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ["adapters.js"],
        });
        const [{ result: pg }] = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => window.__REM_DETECT_PAGINATION__(),
        });
        if (pg) {
          const total = pg.detectedTotalPages || 1;
          const remaining = Math.max(1, total - pg.currentPage + 1);
          const safeMax = Math.min(remaining, 10);
          el("l3MaxPages").max = String(safeMax);
          el("l3MaxPages").value = String(Math.min(3, safeMax));
          const isHomePage = u.pathname === "/" || u.pathname === "";
          if (isHomePage && host.includes("batdongsan.com.vn")) {
            el("l3CategorySelect").value = "https://batdongsan.com.vn/nha-dat-ban-tp-hcm";
            el("l3PageInfo").textContent =
              "Chọn khu vực muốn quét bên dưới rồi bấm Bắt đầu quét tự động:";
          } else {
            el("l3CategorySelect").value = "";
            el("l3PageInfo").textContent =
              `Trang ${pg.currentPage} / ${total} trang (phát hiện ~${pg.cardsOnPage} tin trên trang này)`;
          }
        }
      } catch {
        el("l3PageInfo").textContent = "Chọn số trang muốn quét (1..10 trang/lần).";
      }
    } else {
      el("l3PageInfo").textContent = "Mở trang danh sách trên batdongsan.com.vn hoặc nhatot.com.";
    }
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

// WP-WEB-02 (L2): Listing Page Card Extraction & Batch Excel Export
let currentBatchItems = [];

el("btnExtractBatch").addEventListener("click", async () => {
  clearMessages();
  el("previewBox").classList.add("hidden");
  el("confirmBox").classList.add("hidden");
  el("batchBox").classList.add("hidden");
  setState("Đang quét L2", "badge-working");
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
      func: () => window.__REM_EXTRACT_LISTING_PAGE__(20),
    });

    if (!result || !result.supported) {
      showError(result?.error ?? "Trang hiện tại không hỗ trợ quét danh sách L2.");
      return;
    }
    if (!result.items || result.items.length === 0) {
      showError("Không tìm thấy thẻ tin BĐS nào trên trang này (hãy mở trang danh sách/tìm kiếm).");
      return;
    }

    currentBatchItems = result.items;
    el("batchSummary").textContent =
      `Tìm thấy ${currentBatchItems.length} tin trên trang (${result.adapterName})${result.failedCards ? ` • ${result.failedCards} thẻ bỏ qua` : ""}`;

    const listEl = el("batchList");
    listEl.innerHTML = "";
    currentBatchItems.forEach((item, idx) => {
      const row = document.createElement("label");
      row.style.display = "flex";
      row.style.alignItems = "flex-start";
      row.style.gap = "6px";
      row.style.marginBottom = "6px";
      row.style.fontWeight = "400";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = true;
      cb.dataset.idx = String(idx);
      cb.style.width = "auto";
      const span = document.createElement("span");
      span.textContent = `${idx + 1}. ${item.title}${item.rawExtracted?.priceText ? ` (${item.rawExtracted.priceText})` : ""}`;
      row.appendChild(cb);
      row.appendChild(span);
      listEl.appendChild(row);
    });

    el("batchBox").classList.remove("hidden");
    setState("Cần kiểm tra", "badge-review");
  } catch (err) {
    showError(err instanceof Error ? err.message : "Không thể quét danh sách L2.");
  }
});

function downloadXlsxLocal(items) {
  const headers = [
    "Tiêu đề", "Loại giao dịch", "Loại hình", "Giá bán", "Đơn giá / m2", "Diện tích",
    "Mặt tiền (m)", "Chiều sâu (m)", "Số tầng", "Phòng ngủ", "WC",
    "Pháp lý", "Trích thưởng", "Đầu chủ", "SĐT Đầu chủ",
    "Địa chỉ", "Phường/Xã", "Quận/Huyện", "Tỉnh/Thành",
    "Ghi chú", "Link nguồn", "Link ảnh", "Mã nguồn", "Thời điểm quét",
  ];
  const rows = items.map((it) => [
    it.title ?? "",
    it.transactionType === "RENT" ? "Cho thuê" : it.transactionType === "SALE" ? "Bán" : "",
    it.propertyTypeCode === "LAND" ? "LAND_PLOT" : (it.propertyTypeCode ?? ""),
    typeof it.priceVnd === "number" ? it.priceVnd : "",
    it.pricePerSqmText ?? "",
    typeof it.areaSqm === "number" ? it.areaSqm : "",
    typeof it.frontageM === "number" ? it.frontageM : "",
    typeof it.depthM === "number" ? it.depthM : "",
    typeof it.floors === "number" ? it.floors : "",
    typeof it.bedrooms === "number" ? it.bedrooms : "",
    typeof it.bathrooms === "number" ? it.bathrooms : "",
    it.legalStatus ?? "",
    it.commissionRaw ?? "",
    it.contactName ?? "",
    it.contactPhone ?? "",
    it.fullAddress ?? "",
    it.ward ?? "",
    it.district ?? "",
    it.province ?? "",
    it.notes ?? "",
    it.sourceUrl ?? "",
    (it.imageUrls ?? []).join(" | "),
    it.sourceListingId ?? "",
    it.scrapedAt ?? new Date().toISOString().slice(0, 19).replace("T", " "),
  ]);
  const blob = window.__REM_BUILD_XLSX_BLOB__(headers, rows, "DanhSachBDS");
  const fileName = `RealEstate_AutoScan_${new Date().toISOString().slice(0, 10)}_${items.length}tin.xlsx`;
  const dlUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = dlUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(dlUrl);
  return fileName;
}

el("btnExportBatch").addEventListener("click", () => {
  clearMessages();
  const checked = Array.from(el("batchList").querySelectorAll("input[type='checkbox']:checked"))
    .map((cb) => currentBatchItems[Number(cb.dataset.idx)])
    .filter(Boolean);
  if (checked.length === 0) {
    showError("Vui lòng chọn ít nhất 1 tin để xuất file.");
    return;
  }
  setState("Đang xuất Excel", "badge-working");
  chrome.runtime.sendMessage(
    { type: "EXTENSION_EXPORT_BATCH_XLSX", items: checked },
    (res) => {
      if (!res?.ok || !res.base64) {
        const xlsxName = downloadXlsxLocal(checked);
        setState("Đã xuất Excel", "badge-done");
        el("resultBox").textContent =
          `Đã xuất thành công ${checked.length} tin ra file Excel ${xlsxName} (không cần đăng nhập)! Bạn nạp thẳng vào /collection/import.`;
        el("resultBox").classList.remove("hidden");
        return;
      }
      const bin = atob(res.base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = dlUrl;
      a.download = res.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(dlUrl);
      setState("Đã gửi", "badge-done");
      el("resultBox").textContent =
        `Đã xuất thành công ${checked.length} tin ra file ${res.fileName}! Bạn có thể nạp thẳng vào /collection/import.`;
      el("resultBox").classList.remove("hidden");
    },
  );
});

// WP-WEB-03 (L3): Background-driven Controlled Multi-Page Collection (survives popup close!)
let l3PollTimer = null;

function renderBatchList(items, summaryText) {
  currentBatchItems = items;
  el("batchSummary").textContent = summaryText;
  const listEl = el("batchList");
  listEl.innerHTML = "";
  items.forEach((item, idx) => {
    const row = document.createElement("label");
    row.style.display = "flex";
    row.style.alignItems = "flex-start";
    row.style.gap = "6px";
    row.style.marginBottom = "6px";
    row.style.fontWeight = "400";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = true;
    cb.dataset.idx = String(idx);
    cb.style.width = "auto";
    const span = document.createElement("span");
    span.textContent = `${idx + 1}. ${item.title}${item.rawExtracted?.priceText ? ` (${item.rawExtracted.priceText})` : ""}`;
    row.appendChild(cb);
    row.appendChild(span);
    listEl.appendChild(row);
  });
  el("batchBox").classList.remove("hidden");
}

function pollL3State() {
  chrome.runtime.sendMessage({ type: "L3_GET_STATE" }, (res) => {
    const st = res?.state;
    if (!st) return;
    if (st.running) {
      el("btnStartL3").disabled = true;
      el("btnStopL3").classList.remove("hidden");
      el("l3Progress").classList.remove("hidden");
      el("l3Spinner").classList.remove("hidden");
      el("l3ProgressText").textContent = st.statusText;
      setState("Đang quét L3", "badge-working");
      if (!l3PollTimer) {
        l3PollTimer = setInterval(pollL3State, 1000);
      }
    } else {
      if (l3PollTimer) {
        clearInterval(l3PollTimer);
        l3PollTimer = null;
      }
      el("btnStartL3").disabled = false;
      el("btnStopL3").classList.add("hidden");
      el("l3Spinner").classList.add("hidden");
      if (st.statusText) {
        el("l3Progress").classList.remove("hidden");
        el("l3ProgressText").textContent = st.statusText;
      }
      if (st.items && st.items.length > 0) {
        renderBatchList(
          st.items,
          `Quét L3 xong: ${st.items.length} tin duy nhất (đã lọc trùng xuyên trang).`,
        );
        setState("Cần kiểm tra", "badge-review");
      } else if (st.statusText) {
        setState("Hoàn tất", "badge-done");
      }
      refreshScanMemoryStats();
    }
  });
}

function refreshScanMemoryStats() {
  chrome.runtime.sendMessage({ type: "SCAN_MEMORY_STATS" }, (res) => {
    const count = res?.count ?? 0;
    const node = el("scanMemStats");
    if (node) node.textContent = `Bộ nhớ: ${count.toLocaleString("vi-VN")} tin đã quét`;
  });
}
refreshScanMemoryStats();

el("btnClearMem").addEventListener("click", (e) => {
  e.preventDefault();
  chrome.runtime.sendMessage({ type: "SCAN_MEMORY_CLEAR" }, () => {
    refreshScanMemoryStats();
    el("l3Progress").classList.remove("hidden");
    el("l3Spinner").classList.add("hidden");
    el("l3ProgressText").textContent = "Đã xóa bộ nhớ — lần quét tới sẽ lấy lại từ đầu.";
    setState("Sẵn sàng", "badge-ready");
  });
});

// Check if L3 job is already running or finished when reopening popup
pollL3State();

el("btnStopL3").addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "L3_STOP" }, () => pollL3State());
});

el("btnStartL3").addEventListener("click", async () => {
  clearMessages();
  el("previewBox").classList.add("hidden");
  el("confirmBox").classList.add("hidden");
  el("batchBox").classList.add("hidden");

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    showError("Không xác định được tab hiện tại.");
    return;
  }

  const startUrl = el("l3CategorySelect").value || null;
  const deltaOnly = Boolean(el("chkDeltaOnly")?.checked);

  chrome.runtime.sendMessage(
    { type: "L3_START", tabId: tab.id, startUrl, deltaOnly },
    (res) => {
      if (!res?.ok) {
        showError(res?.error ?? "Không thể bắt đầu quét L3.");
        return;
      }
      pollL3State();
    },
  );
});
