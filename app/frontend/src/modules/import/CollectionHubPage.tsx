import { Link } from "react-router-dom";
import {
  FileSpreadsheet,
  GitCompare,
  ShieldCheck,
  ArrowRight,
  Clock,
} from "lucide-react";
import { PageContainer } from "../../components/layout/PageContainer";
import { PageHeader } from "../../components/layout/PageHeader";

export function CollectionHubPage() {
  return (
    <PageContainer>
      <div className="space-y-6">
        <PageHeader
          title="Thu thập & Nhập dữ liệu"
          description="Nhập nguồn hàng từ Excel/CSV theo chuẩn an toàn dữ liệu và rà soát bản ghi trùng lặp."
          badge={
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              Bảo vệ dữ liệu người dùng (OD-10A-02)
            </span>
          }
        />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="space-y-2">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <h2 className="text-base font-semibold text-slate-900">
                Nhập Excel / CSV (Import Wizard)
              </h2>
              <p className="text-sm text-slate-600">
                Hỗ trợ cấu hình sẵn Thiên Khôi (29 cột) và file Excel/CSV tùy
                chỉnh. Tự động xử lý theo lô (chunked transaction), mặc định bỏ
                qua mã nguồn đã tồn tại (SKIP) và không ghi đè dữ liệu bạn đã
                chỉnh sửa.
              </p>
            </div>
            <div className="mt-5">
              <Link
                to="/collection/import"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700"
              >
                Mở trình nhập Excel / CSV
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="space-y-2">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                <GitCompare className="h-5 w-5" />
              </div>
              <h2 className="text-base font-semibold text-slate-900">
                Hàng đợi xử lý trùng lặp
              </h2>
              <p className="text-sm text-slate-600">
                Kiểm tra và quyết định thủ công các bản ghi có độ tương đồng
                trung bình (MEDIUM) được phát hiện trong quá trình nhập dữ liệu
                từ nhiều nguồn khác nhau.
              </p>
            </div>
            <div className="mt-5">
              <Link
                to="/duplicates"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Xem hàng đợi trùng lặp
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4">
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            <div className="text-xs text-slate-600">
              <span className="font-semibold text-slate-800">
                Thu thập tự động (WP-08 Crawler):
              </span>{" "}
              Chưa kích hoạt trong phiên bản hiện tại. Mọi dữ liệu nguồn hàng
              được đưa vào hệ thống thông qua Import Wizard hoặc thêm thủ công
              để đảm bảo tính chính xác và tuân thủ nguồn dữ liệu.
            </div>
          </div>
        </div>
      </div>
    </PageContainer>
  );
}
