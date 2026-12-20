import { useEffect, useState } from "react";
import { Check, Copy, Megaphone, X } from "lucide-react";
import type { PropertyProfile } from "./property.api";

type Channel = "facebook" | "zalo" | "chotot" | "bds";
type BuyerStyle = "o_thuc" | "dau_tu_ngan" | "dau_tu_dai" | "chdv";

interface MarketingPostModalProps {
  property: PropertyProfile | null;
  onClose: () => void;
}

const CHANNEL_LABELS: Record<Channel, string> = {
  facebook: "Facebook",
  zalo: "Zalo",
  chotot: "Chợ Tốt",
  bds: "Batdongsan.com.vn",
};

const STYLE_LABELS: Record<BuyerStyle, string> = {
  o_thuc: "Mua ở thực",
  dau_tu_ngan: "Đầu tư ngắn hạn",
  dau_tu_dai: "Đầu tư trung / dài hạn",
  chdv: "Xây CHDV / Cho thuê",
};

function getField(prop: PropertyProfile, key: string): string | null {
  const f = prop.customFields?.find((cf) => cf.fieldKey === key);
  const v = f?.fieldValue?.trim();
  return v && v.length > 0 ? v : null;
}

function formatPriceShort(priceVnd: number | null): string {
  if (priceVnd === null) return "Thương lượng";
  if (priceVnd >= 1_000_000_000) {
    return `${Number((priceVnd / 1_000_000_000).toFixed(2))} tỷ`;
  }
  if (priceVnd >= 1_000_000) {
    return `${Number((priceVnd / 1_000_000).toFixed(1))} triệu`;
  }
  return `${priceVnd.toLocaleString("vi-VN")} đ`;
}

function generatePostCopy(
  prop: PropertyProfile,
  channel: Channel,
  style: BuyerStyle,
): string {
  const ward = prop.location?.ward?.trim() || "";
  const province = prop.location?.province?.trim() || "TP Hồ Chí Minh";
  const area = prop.areaSqm !== null ? `${prop.areaSqm}m²` : "Đang cập nhật";
  const frontage = getField(prop, "frontage_m");
  const floors = getField(prop, "floors");
  const priceText = formatPriceShort(prop.priceVnd);
  const unitText =
    prop.unitPricePerSqm !== null
      ? ` (~${Number((prop.unitPricePerSqm / 1_000_000).toFixed(1))} tr/m²)`
      : "";

  const specs = [
    area,
    frontage ? `mặt tiền ${frontage}m` : null,
    floors ? `${floors} tầng` : null,
  ]
    .filter(Boolean)
    .join(" • ");

  const fitLine: Record<BuyerStyle, string> = {
    o_thuc:
      "👉 Phù hợp gia đình mua ở thực, khu dân cư hiện hữu, tiện ích xung quanh đầy đủ.",
    dau_tu_ngan:
      "👉 Hàng hiếm giá tốt khu vực, biên độ tăng giá cao — cực kỳ phù hợp đầu tư lướt sóng / cải tạo.",
    dau_tu_dai:
      "👉 Tài sản giữ tiền bền vững, vị trí trung tâm, thanh khoản cao cho nhà đầu tư trung & dài hạn.",
    chdv: "👉 Diện tích & kết cấu lý tưởng để khai thác căn hộ dịch vụ (CHDV) / dòng tiền cho thuê ổn định.",
  };

  const headline =
    channel === "bds"
      ? `BÁN NHÀ ${ward ? ward.toUpperCase() : ""} - ${province.toUpperCase()} | ${priceText} | ${area}`
      : `NHÀ ĐẸP ${ward ? ward.toUpperCase() : prop.title.toUpperCase()} - ${province.toUpperCase()} | ${priceText}`;

  return [
    headline,
    "",
    `📍 Vị trí: ${[ward, province].filter(Boolean).join(", ")}`,
    `📐 Thông số: ${specs}`,
    `💰 Giá: ${priceText}${unitText} (Thương lượng trực tiếp chính chủ)`,
    `📄 Pháp lý: Sổ hồng riêng, công chứng nhanh`,
    "",
    fitLine[style],
    `📞 Liên hệ xem nhà ngay (Mã: ${prop.code})`,
  ].join("\n");
}

export function MarketingPostModal({
  property,
  onClose,
}: MarketingPostModalProps) {
  const [channel, setChannel] = useState<Channel>("facebook");
  const [style, setStyle] = useState<BuyerStyle>("o_thuc");
  const [draft, setDraft] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (property) {
      setDraft(generatePostCopy(property, channel, style));
      setCopied(false);
    }
  }, [property, channel, style]);

  if (!property) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Soạn tin đăng bài: ${property.title}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-5 shadow-xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <Megaphone className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Soạn tin đăng bài: {property.title}
              </h2>
              <p className="text-xs text-slate-500">
                Mã {property.code} · Tự động điền từ dữ liệu Kho BĐS, bạn có thể
                chỉnh sửa trước khi copy.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(CHANNEL_LABELS) as Channel[]).map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => setChannel(ch)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                channel === ch
                  ? "bg-blue-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {CHANNEL_LABELS[ch]}
            </button>
          ))}
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Phong cách đối tượng khách hàng
          </label>
          <select
            value={style}
            onChange={(e) => setStyle(e.target.value as BuyerStyle)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          >
            {(Object.keys(STYLE_LABELS) as BuyerStyle[]).map((st) => (
              <option key={st} value={st}>
                {STYLE_LABELS[st]}
              </option>
            ))}
          </select>
        </div>

        <textarea
          rows={9}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm leading-relaxed text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
        />

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4" />
                Đã copy bài đăng!
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Copy bài đăng
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
