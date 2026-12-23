import { useCallback, useEffect, useState } from "react";
import { ModalPortal } from "../../components/ModalPortal";
import {
  ExternalLink,
  Image as ImageIcon,
  ShieldAlert,
  Star,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  approvePropertyImageDisplay,
  IMAGE_ORIGIN_LABELS,
  IMAGE_ROLE_LABELS,
  listPropertyImages,
  removePropertyImageRef,
  setPrimaryPropertyImage,
  type UnifiedPropertyImageItem,
} from "./propertyImage.api";

interface Props {
  propertyId: string;
  refreshKey: number;
  onDeleteLocalMedia: (mediaId: string) => Promise<void>;
}

export function PropertyGallerySection({
  propertyId,
  refreshKey,
  onDeleteLocalMedia,
}: Props) {
  const [items, setItems] = useState<UnifiedPropertyImageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [brokenIds, setBrokenIds] = useState<Set<string>>(new Set());
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const loadImages = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listPropertyImages(propertyId);
      setItems(data);
    } catch {
      // Silently preserve existing media section if endpoint fails
    } finally {
      setLoading(false);
    }
  }, [propertyId]);

  useEffect(() => {
    void loadImages();
  }, [loadImages, refreshKey]);

  const handleSetPrimary = async (item: UnifiedPropertyImageItem) => {
    await setPrimaryPropertyImage(propertyId, item.id, item.recordSource);
    await loadImages();
  };

  const handleDelete = async (item: UnifiedPropertyImageItem) => {
    if (!window.confirm("Bạn có chắc muốn gỡ hình ảnh này khỏi bất động sản?")) {
      return;
    }
    if (item.recordSource === "LOCAL_MEDIA") {
      await onDeleteLocalMedia(item.id);
    } else {
      await removePropertyImageRef(propertyId, item.id);
    }
    await loadImages();
  };

  const displayableItems = items.filter(
    (it) => (it.localUrl || it.originalUrl) && !brokenIds.has(it.id),
  );

  if (loading && items.length === 0) {
    return (
      <div className="mt-4 text-xs text-slate-500">Đang tải thư viện ảnh...</div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mt-4 flex flex-col items-center justify-center rounded-md border border-dashed border-slate-200 bg-slate-50/70 py-6 text-center text-xs text-slate-500">
        <ImageIcon className="mb-1.5 h-6 w-6 text-slate-400" />
        <p>Chưa có hình ảnh hoặc tham chiếu ảnh nguồn cho bất động sản này.</p>
      </div>
    );
  }

  return (
    <div className="mt-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {items.map((item) => {
          const externalThumbUrl = item.canDisplayImage
            ? `/api/v1/properties/${propertyId}/images/${item.id}/thumbnail?variant=detail`
            : null;
          const imgSrc = item.localUrl ?? externalThumbUrl ?? item.originalUrl ?? null;
          const isBroken = brokenIds.has(item.id) || item.status === "BROKEN";
          const displayIdx = displayableItems.findIndex((d) => d.id === item.id);

          return (
            <div
              key={`${item.recordSource}-${item.id}`}
              className="group relative flex flex-col overflow-hidden rounded-md border border-slate-200 bg-white"
            >
              <div className="relative h-36 w-full bg-slate-100">
                {imgSrc && !isBroken ? (
                  <img
                    src={imgSrc}
                    alt={item.fileName ?? IMAGE_ORIGIN_LABELS[item.originType]}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onClick={() => displayIdx >= 0 && setLightboxIdx(displayIdx)}
                    onError={() =>
                      setBrokenIds((prev) => new Set(prev).add(item.id))
                    }
                    className="h-full w-full cursor-pointer object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center p-2 text-center text-[11px] text-slate-500">
                    <ShieldAlert className="mb-1 h-5 w-5 text-amber-500" />
                    <span>
                      {isBroken
                        ? "Ảnh không còn truy cập được"
                        : "Ảnh đang chờ xác minh quyền"}
                    </span>
                    {!isBroken && !item.canDisplayImage && item.recordSource === "IMAGE_REF" && (
                      <button
                        type="button"
                        onClick={async () => {
                          await approvePropertyImageDisplay(propertyId, item.id);
                          await loadImages();
                        }}
                        className="mt-1.5 rounded bg-blue-600 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-blue-700"
                      >
                        Cho phép hiển thị
                      </button>
                    )}
                    {item.sourceListingUrl && (
                      <a
                        href={item.sourceListingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-blue-600 hover:underline"
                      >
                        Mở tin gốc <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                )}

                {item.isPrimary && (
                  <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-semibold text-white shadow">
                    <Star className="h-2.5 w-2.5 fill-current" /> Ảnh đại diện
                  </span>
                )}

                <div className="absolute right-1.5 top-1.5 flex items-center gap-1">
                  {!item.isPrimary && item.canDisplayImage && (
                    <button
                      type="button"
                      onClick={() => void handleSetPrimary(item)}
                      className="rounded bg-white/90 p-1 text-amber-600 shadow hover:bg-white"
                      title="Đặt làm ảnh đại diện"
                    >
                      <Star className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDelete(item)}
                    className="rounded bg-white/90 p-1 text-red-600 shadow hover:bg-white"
                    title="Gỡ hình ảnh"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1 border-t border-slate-100 px-2 py-1.5 text-[10px] text-slate-600">
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium">
                  {IMAGE_ORIGIN_LABELS[item.originType]}
                </span>
                {item.sourceListingUrl ? (
                  <a
                    href={item.sourceListingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-0.5 font-medium text-blue-600 hover:underline"
                    title="Mở tin gốc trên sàn"
                  >
                    Tin gốc <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                ) : (
                  <span className="text-slate-400">
                    {IMAGE_ROLE_LABELS[item.imageRole]}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {lightboxIdx !== null && displayableItems[lightboxIdx] && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 overscroll-contain"
            onClick={() => setLightboxIdx(null)}
          >
          <div
            className="relative max-h-[90vh] max-w-4xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxIdx(null)}
              className="absolute -right-2 -top-10 rounded-full bg-white/20 p-1.5 text-white hover:bg-white/30"
              aria-label="Đóng xem ảnh"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={
                displayableItems[lightboxIdx].localUrl ??
                displayableItems[lightboxIdx].originalUrl ??
                ""
              }
              alt="Xem ảnh lớn"
              className="max-h-[82vh] max-w-full rounded-lg object-contain"
            />
            {displayableItems.length > 1 && (
              <div className="mt-2 flex items-center justify-center gap-4 text-white">
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIdx(
                      (lightboxIdx - 1 + displayableItems.length) %
                        displayableItems.length,
                    )
                  }
                  className="rounded bg-white/20 p-1.5 hover:bg-white/30"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <span className="text-xs">
                  {lightboxIdx + 1} / {displayableItems.length}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIdx((lightboxIdx + 1) % displayableItems.length)
                  }
                  className="rounded bg-white/20 p-1.5 hover:bg-white/30"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>
            )}
          </div>
        </div>
        </ModalPortal>
      )}
    </div>
  );
}
