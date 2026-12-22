let currentPayload = null;

const el = (id) => document.getElementById(id);

function showError(msg) {
  el("errorBox").textContent = msg;
  el("errorBox").classList.remove("hidden");
}

function clearMessages() {
  el("errorBox").classList.add("hidden");
  el("warnBox").classList.add("hidden");
  el("resultBox").classList.add("hidden");
}

el("btnExtract").addEventListener("click", async () => {
  clearMessages();
  el("previewBox").classList.add("hidden");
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
    el("adapterBadge").textContent = `Nguồn: ${result.adapterName} | ${result.sourceUrl}`;
    el("fTitle").value = result.extracted.title ?? "";
    el("fPrice").value = result.extracted.priceRaw ?? "";
    el("fArea").value = result.extracted.areaRaw ?? "";
    el("fAddress").value = result.extracted.addressRaw ?? "";
    el("fTx").value = result.extracted.transactionTypeRaw ?? "";
    el("fPropType").value = result.extracted.propertyTypeRaw ?? "";
    el("fDesc").value = result.extracted.description ?? "";
    el("fImgCount").value = `${result.extracted.imageUrls?.length ?? 0} ảnh`;

    if (result.warnings?.length) {
      el("warnBox").textContent = `Cảnh báo: ${result.warnings.join(" • ")}`;
      el("warnBox").classList.remove("hidden");
    }

    el("previewBox").classList.remove("hidden");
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
  const payload = {
    sourceUrl: currentPayload.sourceUrl,
    adapterId: currentPayload.adapterId,
    adapterName: currentPayload.adapterName,
    extracted: {
      ...currentPayload.extracted,
      title: el("fTitle").value.trim() || null,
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
      el("resultBox").textContent =
        `Đã gửi thành công qua Canonical Ingestion! Trạng thái trùng lặp (TQ-01): ${dup?.classification ?? "LOW"} — ${dup?.reason ?? ""}`;
      el("resultBox").classList.remove("hidden");
    },
  );
});
