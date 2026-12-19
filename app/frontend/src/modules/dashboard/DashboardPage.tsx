import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PageContainer } from "../../components/layout/PageContainer";
import { PageHeader } from "../../components/layout/PageHeader";
import { fetchDashboardSummary, type DashboardSummary } from "./dashboardApi";

const AVAILABILITY_LABELS: Record<string, string> = {
  NEWLY_COLLECTED: "Mới thu thập",
  AVAILABLE: "Đang bán / cho thuê",
  NEGOTIATING: "Đang thương lượng",
  SOLD: "Đã bán",
  RENTED: "Đã cho thuê",
  UNAVAILABLE: "Tạm ngưng",
};

export function DashboardPage() {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDashboardSummary();
      setData(res);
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
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Link
                to="/properties"
                className="rounded-xl border border-slate-200 bg-white p-4 hover:border-slate-300"
              >
                <p className="text-xs font-medium text-slate-500">
                  BĐS đang quản lý
                </p>
                <p className="mt-1 text-2xl font-semibold text-slate-900">
                  {data.kpis.activeProperties}
                </p>
              </Link>
              <Link
                to="/customers"
                className="rounded-xl border border-slate-200 bg-white p-4 hover:border-slate-300"
              >
                <p className="text-xs font-medium text-slate-500">
                  Khách hàng đang theo dõi
                </p>
                <p className="mt-1 text-2xl font-semibold text-slate-900">
                  {data.kpis.activeCustomers}
                </p>
              </Link>
              <Link
                to="/customers"
                className="rounded-xl border border-slate-200 bg-white p-4 hover:border-slate-300"
              >
                <p className="text-xs font-medium text-slate-500">
                  Lịch hẹn hôm nay
                </p>
                <p className="mt-1 text-2xl font-semibold text-slate-900">
                  {data.kpis.todayAppointments}
                </p>
              </Link>
              <Link
                to="/customers"
                className="rounded-xl border border-slate-200 bg-white p-4 hover:border-slate-300"
              >
                <p className="text-xs font-medium text-slate-500">
                  Việc quá hạn
                </p>
                <p className="mt-1 text-2xl font-semibold text-red-600">
                  {data.kpis.overdueTasks}
                </p>
              </Link>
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
