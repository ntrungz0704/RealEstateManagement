import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Building2,
  Calendar,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { Link } from "react-router-dom";
import { PageContainer } from "../../components/layout/PageContainer";
import { PageHeader } from "../../components/layout/PageHeader";
import { getFinanceSummaryApi, type CashflowSummary } from "../finance/finance.api";
import { fetchDashboardSummary, type DashboardSummary } from "./dashboardApi";

const AVAILABILITY_LABELS: Record<string, string> = {
  NEWLY_COLLECTED: "Mới thu thập",
  FOR_SALE: "Đang bán",
  FOR_RENT: "Cho thuê",
  AVAILABLE: "Đang bán / cho thuê",
  NEGOTIATING: "Đang thương lượng",
  ON_HOLD: "Tạm giữ",
  TRANSACTED: "Đã giao dịch",
  SOLD: "Đã bán",
  RENTED: "Đã cho thuê",
  UNAVAILABLE: "Tạm ngưng",
};

function formatVndCompact(vnd: number | undefined): string {
  if (vnd === undefined || !Number.isFinite(vnd)) return "0 ₫";
  if (Math.abs(vnd) >= 1_000_000_000) {
    return `${(vnd / 1_000_000_000).toFixed(2).replace(/\.?0+$/, "")} tỷ`;
  }
  if (Math.abs(vnd) >= 1_000_000) {
    return `${(vnd / 1_000_000).toFixed(1).replace(/\.0$/, "")} tr`;
  }
  return `${vnd.toLocaleString("vi-VN")} ₫`;
}

export function DashboardPage() {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [finance, setFinance] = useState<CashflowSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, fin] = await Promise.all([
        fetchDashboardSummary(),
        getFinanceSummaryApi().catch(() => null),
      ]);
      setData(res);
      setFinance(fin);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể tải tổng quan.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <PageContainer>
      <PageHeader
        title="Tổng quan"
        description={`Hoạt động bất động sản & CRM hôm nay (${new Date().toLocaleDateString("vi-VN")})`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              to="/properties"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Quản lý kho BĐS
            </Link>
            <Link
              to="/customers"
              className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              Quản lý khách hàng
            </Link>
            <Link
              to="/import"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Nhập Excel/CSV
            </Link>
          </div>
        }
      />

      {loading && (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Đang tải tổng quan hệ thống...
        </div>
      )}

      {!loading && error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800 flex items-center justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void load()}
            className="rounded bg-red-700 px-3 py-1.5 text-xs font-medium text-white"
          >
            Thử lại
          </button>
        </div>
      )}

      {!loading && data && (
        <div className="space-y-6">
          {data.sectionErrors.kpis ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {data.sectionErrors.kpis}
            </div>
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Link
                  to="/properties"
                  className="flex items-start justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:border-blue-300 hover:shadow-md"
                >
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      BĐS đang quản lý
                    </p>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">
                      {data.kpis.activeProperties.toLocaleString("vi-VN")}
                    </p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    <Building2 className="h-5 w-5" />
                  </div>
                </Link>
                <Link
                  to="/customers"
                  className="flex items-start justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:border-emerald-300 hover:shadow-md"
                >
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      Khách hàng đang theo dõi
                    </p>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">
                      {data.kpis.activeCustomers.toLocaleString("vi-VN")}
                    </p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                    <Users className="h-5 w-5" />
                  </div>
                </Link>
                <Link
                  to="/customers"
                  className="flex items-start justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:border-amber-300 hover:shadow-md"
                >
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      Lịch hẹn hôm nay
                    </p>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">
                      {data.kpis.todayAppointments.toLocaleString("vi-VN")}
                    </p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                    <Calendar className="h-5 w-5" />
                  </div>
                </Link>
                <Link
                  to="/customers"
                  className="flex items-start justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:border-rose-300 hover:shadow-md"
                >
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      Việc quá hạn
                    </p>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-rose-600">
                      {data.kpis.overdueTasks.toLocaleString("vi-VN")}
                    </p>
                  </div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
                    <AlertCircle className="h-5 w-5" />
                  </div>
                </Link>
              </div>

              {/* Cashflow Section — Enterprise Layout (WP-11C Gated, zero fake data) */}
              <section
                aria-label="Tổng quan dòng tiền"
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
                      <Wallet className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        Dòng tiền & Hoa hồng cá nhân
                      </h2>
                      <p className="text-xs text-slate-500">
                        Đồng bộ trực tiếp từ module Tài chính & Hoa hồng
                      </p>
                    </div>
                  </div>
                  <Link
                    to="/finance"
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100"
                  >
                    <TrendingUp className="h-3 w-3" />
                    Mở Tài chính & Hoa hồng
                  </Link>
                </div>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    {
                      label: "Tổng tiền thực nhận",
                      value: formatVndCompact(finance?.totalIncomeVnd),
                      tone: "text-emerald-700",
                    },
                    {
                      label: "Tổng chi phí thực tế",
                      value: formatVndCompact(finance?.totalExpenseVnd),
                      tone: "text-rose-700",
                    },
                    {
                      label: "Dòng tiền ròng",
                      value: formatVndCompact(finance?.netCashflowVnd),
                      tone: "text-slate-900",
                    },
                    {
                      label: "Hoa hồng còn phải thu",
                      value: formatVndCompact(finance?.pendingCommissionVnd),
                      tone: "text-amber-700",
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-lg border border-slate-100 bg-slate-50/70 p-3"
                    >
                      <p className="text-xs font-medium text-slate-500">
                        {item.label}
                      </p>
                      <p className={`mt-1 text-lg font-semibold ${item.tone}`}>
                        {item.value}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  Lịch hẹn sắp tới
                </h2>
                <Link
                  to="/customers"
                  className="text-xs font-medium text-slate-600 hover:underline"
                >
                  Xem tất cả
                </Link>
              </div>
              {data.sectionErrors.upcomingAppointments ? (
                <p className="text-xs text-red-600">
                  {data.sectionErrors.upcomingAppointments}
                </p>
              ) : data.upcomingAppointments.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Không có lịch hẹn sắp tới.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 text-sm">
                  {data.upcomingAppointments.map((a) => (
                    <li
                      key={a.id}
                      className="flex items-center justify-between py-2"
                    >
                      <div>
                        <span className="font-medium text-slate-900">
                          {a.customerName ?? a.customerId}
                        </span>{" "}
                        <span className="text-xs text-slate-500">
                          · {a.propertyCode ?? a.propertyId}
                        </span>
                      </div>
                      <span className="text-xs text-slate-600">
                        {new Date(a.scheduledAt).toLocaleString("vi-VN")}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  Công việc cần xử lý
                </h2>
                <Link
                  to="/customers"
                  className="text-xs font-medium text-slate-600 hover:underline"
                >
                  Xem tất cả
                </Link>
              </div>
              {data.sectionErrors.attentionTasks ? (
                <p className="text-xs text-red-600">
                  {data.sectionErrors.attentionTasks}
                </p>
              ) : data.attentionTasks.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Không có công việc cần xử lý.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 text-sm">
                  {data.attentionTasks.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-center justify-between py-2"
                    >
                      <div>
                        <span className="font-medium text-slate-900">
                          {t.title}
                        </span>
                        {t.isOverdue && (
                          <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-xs text-red-700">
                            Quá hạn
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-slate-500">
                        {t.customerName ?? t.customerId}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  Phân bổ nguồn hàng
                </h2>
                <Link
                  to="/properties"
                  className="text-xs font-medium text-slate-600 hover:underline"
                >
                  Mở kho BĐS
                </Link>
              </div>
              {data.sectionErrors.propertyByAvailability ? (
                <p className="text-xs text-red-600">
                  {data.sectionErrors.propertyByAvailability}
                </p>
              ) : data.propertyByAvailability.length === 0 ? (
                <p className="text-xs text-slate-500">Chưa có dữ liệu BĐS.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {data.propertyByAvailability.map((row) => (
                    <li
                      key={row.status}
                      className="flex items-center justify-between"
                    >
                      <span className="text-slate-700">
                        {AVAILABILITY_LABELS[row.status] ?? row.status}
                      </span>
                      <span className="font-semibold text-slate-900">
                        {row.count}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  Tương tác gần đây
                </h2>
                <Link
                  to="/customers"
                  className="text-xs font-medium text-slate-600 hover:underline"
                >
                  Xem tất cả
                </Link>
              </div>
              {data.sectionErrors.recentInteractions ? (
                <p className="text-xs text-red-600">
                  {data.sectionErrors.recentInteractions}
                </p>
              ) : data.recentInteractions.length === 0 ? (
                <p className="text-xs text-slate-500">Chưa có tương tác nào.</p>
              ) : (
                <ul className="divide-y divide-slate-100 text-sm">
                  {data.recentInteractions.map((i) => (
                    <li key={i.id} className="py-2">
                      <span className="font-medium text-slate-900">
                        {i.customerName ?? i.customerId}
                      </span>
                      : <span className="text-slate-700">{i.content}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </PageContainer>
  );
}
