import { useEffect, useState } from "react";
import { Images, X } from "lucide-react";
import { deletePropertyMedia } from "./property.api";
import { PropertyGallerySection } from "./PropertyGallerySection";

interface PropertyImageGalleryModalProps {
  propertyId: string;
  propertyCode: string;
  propertyTitle: string;
  onClose: () => void;
  onChanged?: () => void;
}

export function PropertyImageGalleryModal({
  propertyId,
  propertyCode,
  propertyTitle,
  onClose,
  onChanged,
}: PropertyImageGalleryModalProps) {
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleDeleteLocalMedia = async (mediaId: string) => {
    await deletePropertyMedia(propertyId, mediaId);
    setRefreshKey((k) => k + 1);
    onChanged?.();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Thư viện ảnh ${propertyCode}`}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Images className="h-4 w-4 text-blue-600" />
              <h2 className="truncate text-sm font-semibold text-slate-900">
                Thư viện hình ảnh — {propertyCode}
              </h2>
            </div>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {propertyTitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Đóng thư viện ảnh"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 pb-5">
          <PropertyGallerySection
            propertyId={propertyId}
            refreshKey={refreshKey}
            onDeleteLocalMedia={handleDeleteLocalMedia}
          />
        </div>
      </div>
    </div>
  );
}
