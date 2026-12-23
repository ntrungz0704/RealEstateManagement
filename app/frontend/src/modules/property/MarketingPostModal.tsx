import { useEffect, useState } from "react";
import { ModalPortal } from "../../components/ModalPortal";
import {
  AlertTriangle,
  Check,
  Copy,
  Megaphone,
  RotateCcw,
  Save,
  Sparkles,
  X,
} from "lucide-react";
import type { PropertyProfile } from "./property.api";
import {
  listPropertyImages,
  type UnifiedPropertyImageItem,
} from "./propertyImage.api";
import {
  MARKETING_AUDIENCE_LABELS,
  MARKETING_PLATFORM_LABELS,
  MARKETING_PURPOSE_LABELS,
  createMarketingDraft,
  generateMarketingContent,
  listMarketingDrafts,
  updateMarketingDraft,
  type GeneratedMarketingContent,
  type MarketingAudience,
  type MarketingDraftRecord,
  type MarketingPlatform,
  type MarketingPurpose,
  type MarketingQualityReport,
} from "../marketing/marketing.api";

interface MarketingPostModalProps {
  property: PropertyProfile | null;
  onClose: () => void;
  onDraftSaved?: () => void;
}

const PLATFORMS: MarketingPlatform[] = [
  "FACEBOOK_GROUPS",
  "TIKTOK",
  "ZALO",
  "CHOTOT",
  "BATDONGSAN",
];

export function MarketingPostModal({
  property,
  onClose,
  onDraftSaved,
}: MarketingPostModalProps) {
  const [platform, setPlatform] = useState<MarketingPlatform>("FACEBOOK_GROUPS");
  const [marketingPurpose, setMarketingPurpose] =
    useState<MarketingPurpose>("OWNER_OCCUPIER");
  const [targetAudience, setTargetAudience] =
    useState<MarketingAudience>("OWNER_OCCUPIER_BUYER");
  const [customInstructions, setCustomInstructions] = useState("");
  const [tiktokDuration, setTiktokDuration] = useState<15 | 30 | 60>(30);

  const [headline, setHeadline] = useState("");
  const [body, setBody] = useState("");
  const [caption, setCaption] = useState("");
  const [hashtags, setHashtags] = useState("");
  const [cta, setCta] = useState("");

  const [generatedRef, setGeneratedRef] =
    useState<GeneratedMarketingContent | null>(null);
  const [quality, setQuality] = useState<MarketingQualityReport | null>(null);
  const [savedDrafts, setSavedDrafts] = useState<MarketingDraftRecord[]>([]);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [propertyImages, setPropertyImages] = useState<UnifiedPropertyImageItem[]>([]);
  const [selectedImageIds, setSelectedImageIds] = useState<string[]>([]);

  useEffect(() => {
    if (!property) return;
    let cancelled = false;
    listPropertyImages(property.id)
      .then((items) => {
        if (cancelled) return;
        const list = Array.isArray(items) ? items : [];
        setPropertyImages(list);
        setSelectedImageIds(
          list.filter((i) => i.canUseForMarketing).slice(0, 6).map((i) => i.id),
        );
      })
      .catch(() => {
        if (!cancelled) setPropertyImages([]);
      });
    return () => {
      cancelled = true;
    };
  }, [property?.id]);

  useEffect(() => {
    if (!property) return;
    let cancelled = false;

    async function loadPlatformState() {
      setLoading(true);
      setFeedback(null);
      try {
        const [drafts, genRes] = await Promise.all([
          listMarketingDrafts(property!.id, platform),
          generateMarketingContent(property!.id, platform, {
            tiktokDurationSec: platform === "TIKTOK" ? tiktokDuration : undefined,
            marketingPurpose,
            targetAudience,
            customInstructions:
              targetAudience === "CUSTOM" ? customInstructions : undefined,
          }),
        ]);
        if (cancelled) return;
        setSavedDrafts(drafts);
        setGeneratedRef(genRes.generated);
        setQuality(genRes.generated.quality);

        const matchingDraft = drafts.find(
          (d) =>
            d.marketingPurpose === marketingPurpose &&
            d.targetAudience === targetAudience,
        );
        if (matchingDraft) {
          setActiveDraftId(matchingDraft.id);
          setHeadline(matchingDraft.headline);
          setBody(matchingDraft.body);
          setCaption(matchingDraft.caption ?? "");
          setHashtags(matchingDraft.hashtags ?? "");
          setCta(matchingDraft.cta ?? "");
        } else {
          setActiveDraftId(null);
          setHeadline(genRes.generated.headline);
          setBody(genRes.generated.body);
          setCaption(genRes.generated.caption);
          setHashtags(genRes.generated.hashtags);
          setCta(genRes.generated.cta);
        }
      } catch (err) {
        if (!cancelled) {
          setFeedback(
            err instanceof Error ? err.message : "Không thể tải nội dung.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadPlatformState();
    return () => {
      cancelled = true;
    };
  }, [
    property,
    platform,
    tiktokDuration,
    marketingPurpose,
    targetAudience,
    customInstructions,
  ]);

  if (!property) return null;

  const fullContent = [headline, body, caption, hashtags, cta]
    .map((s) => s.trim())
    .filter(Boolean)
    .join("\n\n");

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setFeedback("Trình duyệt không cho phép sao chép tự động.");
    }
  };

  const handleSave = async () => {
    if (!headline.trim() || !body.trim()) {
      setFeedback("Tiêu đề và nội dung chính không được để trống.");
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      if (activeDraftId) {
        const res = await updateMarketingDraft(activeDraftId, {
          headline,
          body,
          caption: caption || null,
          hashtags: hashtags || null,
          cta: cta || null,
        });
        setQuality(res.quality);
        setFeedback("Đã cập nhật bản nháp thành công.");
      } else {
        const res = await createMarketingDraft(property.id, {
          platform,
          marketingPurpose,
          targetAudience,
          headline,
          body,
          caption: caption || null,
          hashtags: hashtags || null,
          cta: cta || null,
          originalGeneratedJson: generatedRef
            ? JSON.stringify(generatedRef)
            : null,
        });
        setActiveDraftId(res.draft.id);
        setQuality(res.quality);
        setFeedback("Đã lưu bản nháp mới thành công.");
      }
      const refreshed = await listMarketingDrafts(property.id, platform);
      setSavedDrafts(refreshed);
      onDraftSaved?.();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Lưu bản nháp thất bại.");
    } finally {
      setSaving(false);
    }
  };

  const handleResetToGenerated = () => {
    if (!generatedRef) return;
    if (
      !window.confirm(
        "Khôi phục lại nội dung mẫu ban đầu? Các chỉnh sửa chưa lưu sẽ bị ghi đè.",
      )
    ) {
      return;
    }
    setHeadline(generatedRef.headline);
    setBody(generatedRef.body);
    setCaption(generatedRef.caption);
    setHashtags(generatedRef.hashtags);
    setCta(generatedRef.cta);
    setFeedback("Đã khôi phục về bản mẫu tạo từ dữ liệu BĐS.");
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-3 sm:p-4 overscroll-contain"
        role="dialog"
        aria-modal="true"
        aria-label="Marketing Content Studio — Soạn nội dung đăng tin"
      >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
              <Megaphone className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                Marketing Content Studio — {property.code}
              </h2>
              <p className="max-w-md truncate text-xs text-slate-500">
                {property.title} • Tạo mẫu cục bộ (Template) — Không tự động đăng bài
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Platform & Targeting bar */}
        <div className="space-y-2 border-b border-slate-200 bg-slate-50 px-5 py-2.5">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <label className="mb-0.5 block text-[11px] font-semibold text-slate-600">
                Mục đích tiếp thị
              </label>
              <select
                aria-label="Mục đích tiếp thị"
                value={marketingPurpose}
                onChange={(e) =>
                  setMarketingPurpose(e.target.value as MarketingPurpose)
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
              >
                {(
                  Object.keys(MARKETING_PURPOSE_LABELS) as MarketingPurpose[]
                ).map((k) => (
                  <option key={k} value={k}>
                    {MARKETING_PURPOSE_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-0.5 block text-[11px] font-semibold text-slate-600">
                Đối tượng khách hàng mục tiêu
              </label>
              <select
                aria-label="Đối tượng khách hàng mục tiêu"
                value={targetAudience}
                onChange={(e) =>
                  setTargetAudience(e.target.value as MarketingAudience)
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
              >
                {(
                  Object.keys(MARKETING_AUDIENCE_LABELS) as MarketingAudience[]
                ).map((k) => (
                  <option key={k} value={k}>
                    {MARKETING_AUDIENCE_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {targetAudience === "CUSTOM" && (
            <div>
              <label className="mb-0.5 block text-[11px] font-semibold text-slate-600">
                Yêu cầu riêng cho đối tượng tùy chỉnh
              </label>
              <input
                type="text"
                value={customInstructions}
                onChange={(e) => setCustomInstructions(e.target.value)}
                placeholder="Ví dụ: nhấn mạnh phù hợp mở văn phòng công ty nhỏ hoặc ở kết hợp kinh doanh..."
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            {PLATFORMS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPlatform(p)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  platform === p
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                {MARKETING_PLATFORM_LABELS[p]}
              </button>
            ))}
            {platform === "TIKTOK" && (
              <div className="ml-auto flex items-center gap-1.5 text-xs">
                <span className="text-slate-500">Thời lượng:</span>
                {([15, 30, 60] as const).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setTiktokDuration(sec)}
                    className={`rounded px-2 py-1 text-xs font-medium ${
                      tiktokDuration === sec
                        ? "bg-blue-600 text-white"
                        : "border border-slate-200 bg-white text-slate-600"
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 lg:grid-cols-3">
          {/* Left panel: Missing data + Quality checklist */}
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
              <div className="font-semibold text-slate-800">
                Thông tin BĐS gốc ({property.code})
              </div>
              <div className="mt-1.5 space-y-1 text-slate-600">
                <div>
                  Bản nháp đã lưu ({MARKETING_PLATFORM_LABELS[platform]}):{" "}
                  <strong>{savedDrafts.length}</strong>
                </div>
                <div className="text-[11px] text-slate-500">
                  Chỉnh sửa bản nháp không làm thay đổi dữ liệu gốc của BĐS.
                </div>
              </div>
            </div>

            {generatedRef && generatedRef.missingFields.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-amber-800">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Dữ liệu còn thiếu ({generatedRef.missingFields.length})
                </div>
                <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-amber-800">
                  {generatedRef.missingFields.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </div>
            )}

            {quality && (
              <div className="rounded-lg border border-slate-200 bg-white p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800">
                    Checklist chất lượng nội dung
                  </span>
                  <span className="rounded-full bg-blue-50 px-2 py-0.5 font-bold text-blue-700">
                    {quality.checklistScore}% ({quality.passedChecks}/
                    {quality.totalChecks})
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  {quality.checklistLabel}
                </p>
                {quality.warnings.length > 0 ? (
                  <ul className="mt-2 space-y-1 text-amber-700">
                    {quality.warnings.map((w) => (
                      <li key={w.code} className="flex items-start gap-1.5">
                        <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                        <span>{w.message}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-emerald-700">
                    Đạt toàn bộ tiêu chí kiểm tra cơ bản.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Main panel: Editor */}
          <div className="space-y-3 lg:col-span-2">
            {loading ? (
              <div className="py-12 text-center text-xs text-slate-500">
                Đang tải dữ liệu và tạo mẫu nội dung...
              </div>
            ) : (
              <>
                {feedback && (
                  <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-800">
                    {feedback}
                  </div>
                )}

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700">
                      Tiêu đề (Headline)
                    </label>
                    <button
                      type="button"
                      onClick={() => void copyText("headline", headline)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline"
                    >
                      {copiedKey === "headline" ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      {copiedKey === "headline" ? "Đã chép" : "Chép tiêu đề"}
                    </button>
                  </div>
                  <input
                    type="text"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {platform === "TIKTOK"
                      ? "Kịch bản video (Hook / Cảnh quay / Lời thoại)"
                      : "Nội dung chi tiết (Body)"}
                  </label>
                  <textarea
                    rows={8}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 p-3 font-sans text-xs leading-relaxed focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-700">
                        Caption ngắn
                      </label>
                      {caption && (
                        <button
                          type="button"
                          onClick={() => void copyText("caption", caption)}
                          className="text-[11px] font-medium text-blue-600 hover:underline"
                        >
                          {copiedKey === "caption" ? "Đã chép" : "Chép caption"}
                        </button>
                      )}
                    </div>
                    <textarea
                      rows={2}
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 p-2 text-xs focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Hashtags
                    </label>
                    <textarea
                      rows={2}
                      value={hashtags}
                      onChange={(e) => setHashtags(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 p-2 text-xs focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Lời kêu gọi hành động (CTA)
                  </label>
                  <input
                    type="text"
                    value={cta}
                    onChange={(e) => setCta(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
                  />
                </div>

                {/* WP-IMAGE-02: Authorized-only Marketing Image Picker */}
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-semibold text-slate-800">
                      Hình ảnh đính kèm Marketing (chỉ ảnh đã xác minh quyền)
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Đã chọn: {selectedImageIds.length} ảnh
                    </span>
                  </div>
                  {(() => {
                    const authorized = propertyImages.filter((i) => i.canUseForMarketing);
                    const blockedCount = propertyImages.length - authorized.length;
                    return (
                      <div className="space-y-2">
                        {authorized.length === 0 ? (
                          <div className="text-xs text-slate-500">
                            Chưa có ảnh nào được phép dùng cho Marketing. Hãy tải ảnh do bạn sở hữu trong Thư viện hình ảnh BĐS.
                          </div>
                        ) : (
                          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                            {authorized.map((img) => {
                              const checked = selectedImageIds.includes(img.id);
                              return (
                                <button
                                  key={img.id}
                                  type="button"
                                  onClick={() =>
                                    setSelectedImageIds((prev) =>
                                      prev.includes(img.id)
                                        ? prev.filter((id) => id !== img.id)
                                        : [...prev, img.id],
                                    )
                                  }
                                  className={`relative overflow-hidden rounded-md border-2 text-left transition ${
                                    checked
                                      ? "border-blue-600 ring-2 ring-blue-100"
                                      : "border-slate-200 opacity-75 hover:opacity-100"
                                  }`}
                                >
                                  {img.localUrl ? (
                                    <img
                                      src={img.localUrl}
                                      alt={img.fileName ?? "Ảnh BĐS"}
                                      className="h-14 w-full object-cover"
                                    />
                                  ) : (
                                    <div className="flex h-14 items-center justify-center bg-slate-100 text-[10px] text-slate-500">
                                      Ảnh hợp lệ
                                    </div>
                                  )}
                                  {checked && (
                                    <span className="absolute right-1 top-1 rounded-full bg-blue-600 p-0.5 text-white">
                                      <Check className="h-2.5 w-2.5" />
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        {blockedCount > 0 && (
                          <div className="flex items-center gap-1.5 rounded-md bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800 border border-amber-200">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              {blockedCount} ảnh nguồn đang bị chặn cho Marketing (mặc định fail-closed PERMISSION_REQUIRED).
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetToGenerated}
              disabled={!generatedRef || loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Khôi phục bản mẫu
            </button>
            <span className="hidden items-center gap-1 text-[11px] text-slate-400 sm:inline-flex">
              <Sparkles className="h-3 w-3" />
              Tạo từ mẫu xác định (không gửi dữ liệu ra ngoài)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void copyText("full", fullContent)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              {copiedKey === "full" ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedKey === "full" ? "Đã chép toàn bộ" : "Chép toàn bộ"}
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving || loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Đang lưu..." : activeDraftId ? "Cập nhật nháp" : "Lưu bản nháp"}
            </button>
          </div>
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}
