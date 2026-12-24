import { useCallback, useEffect, useState } from "react";
import { PageContainer } from "../../components/layout/PageContainer";
import { PageHeader } from "../../components/layout/PageHeader";
import { CustomerFollowUpTabs } from "../followup/CustomerFollowUpTabs";
import {
  CUSTOMER_PIPELINE_STAGES,
  CUSTOMER_PROPERTY_STATUSES,
  CUSTOMER_SOURCE_TAGS,
  LINK_STATUS_LABELS,
  PIPELINE_STAGE_LABELS,
  SOURCE_TAG_LABELS,
  createCustomer,
  deleteCustomer,
  getCustomerDetail,
  linkCustomerProperty,
  listCustomers,
  unlinkCustomerProperty,
  updateCustomer,
  updateCustomerPropertyLink,
  type CustomerDetail,
  type CustomerPipelineStage,
  type CustomerPropertyStatus,
  type CustomerRecord,
  type CustomerSourceTag,
} from "./customerApi";

export function CustomersPage() {
  const [items, setItems] = useState<CustomerRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [pipelineFilter, setPipelineFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formFullName, setFormFullName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formSource, setFormSource] = useState<CustomerSourceTag>("MANUAL");
  const [formStage, setFormStage] = useState<CustomerPipelineStage>("NEW_LEAD");
  const [formLocation, setFormLocation] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [detail, setDetail] = useState<CustomerDetail | null>(null);
  const [newPropId, setNewPropId] = useState("");
  const [newLinkStatus, setNewLinkStatus] =
    useState<CustomerPropertyStatus>("INTERESTED");

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listCustomers({
        page,
        pageSize: 20,
        q: q || undefined,
        pipelineStage: pipelineFilter || undefined,
        sourceTag: sourceFilter || undefined,
      });
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải danh sách khách hàng.",
      );
    } finally {
      setLoading(false);
    }
  }, [page, q, pipelineFilter, sourceFilter]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const openCreate = () => {
    setEditingId(null);
    setFormFullName("");
    setFormPhone("");
    setFormEmail("");
    setFormSource("MANUAL");
    setFormStage("NEW_LEAD");
    setFormLocation("");
    setFormNotes("");
    setFormError(null);
    setShowForm(true);
  };

  const openEdit = (c: CustomerRecord) => {
    setEditingId(c.id);
    setFormFullName(c.fullName);
    setFormPhone(c.phone ?? "");
    setFormEmail(c.email ?? "");
    setFormSource(c.sourceTag);
    setFormStage(c.pipelineStage);
    setFormLocation(c.preferredLocation ?? "");
    setFormNotes(c.notes ?? "");
    setFormError(null);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setFormError(null);
    try {
      const payload = {
        fullName: formFullName,
        phone: formPhone || null,
        email: formEmail || null,
        sourceTag: formSource,
        pipelineStage: formStage,
        preferredLocation: formLocation || null,
        notes: formNotes || null,
      };
      if (editingId) {
        await updateCustomer(editingId, payload);
        setFeedback("Đã cập nhật thông tin khách hàng.");
      } else {
        await createCustomer(payload);
        setFeedback("Đã thêm khách hàng mới.");
      }
      setShowForm(false);
      await loadList();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Không thể lưu khách hàng.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Bạn có chắc muốn xóa khách hàng này?")) return;
    try {
      await deleteCustomer(id);
      setFeedback("Đã xóa khách hàng.");
      if (detail?.id === id) setDetail(null);
      await loadList();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể xóa khách hàng.",
      );
    }
  };

  const openDetail = async (id: string) => {
    try {
      const d = await getCustomerDetail(id);
      setDetail(d);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải chi tiết khách hàng.",
      );
    }
  };

  const handleStageChange = async (
    customerId: string,
    stage: CustomerPipelineStage,
  ) => {
    try {
      const updated = await updateCustomer(customerId, {
        pipelineStage: stage,
      });
      setDetail(updated);
      setFeedback("Đã cập nhật giai đoạn pipeline.");
      await loadList();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể cập nhật giai đoạn.",
      );
    }
  };

  const handleAddPropertyLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !newPropId.trim()) return;
    try {
      await linkCustomerProperty(detail.id, newPropId.trim(), {
        status: newLinkStatus,
      });
      setNewPropId("");
      setFeedback("Đã liên kết bất động sản.");
      await openDetail(detail.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể liên kết bất động sản.",
      );
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title="Khách hàng (CRM)"
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            + Thêm khách hàng
          </button>
        }
      />

      {feedback && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800">
          {feedback}
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="mb-4 flex flex-wrap gap-3">
        <input
          type="text"
          aria-label="Tìm kiếm khách hàng theo tên, SĐT, email"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder="Tìm theo tên, SĐT, email..."
          className="w-64 rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <select
          aria-label="Lọc theo giai đoạn khách hàng"
          value={pipelineFilter}
          onChange={(e) => {
            setPipelineFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">Tất cả giai đoạn</option>
          {CUSTOMER_PIPELINE_STAGES.map((s) => (
            <option key={s} value={s}>
              {PIPELINE_STAGE_LABELS[s]}
            </option>
          ))}
        </select>
        <select
          aria-label="Lọc theo nguồn khách hàng"
          value={sourceFilter}
          onChange={(e) => {
            setSourceFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">Tất cả nguồn</option>
          {CUSTOMER_SOURCE_TAGS.map((s) => (
            <option key={s} value={s}>
              {SOURCE_TAG_LABELS[s]}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Đang tải danh sách khách hàng...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Chưa có khách hàng nào phù hợp.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Họ tên</th>
                <th className="px-4 py-3">SĐT</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Nguồn</th>
                <th className="px-4 py-3">Giai đoạn</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {items.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">
                    <button
                      type="button"
                      onClick={() => void openDetail(c.id)}
                      className="text-left hover:underline"
                    >
                      {c.fullName}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{c.phone ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-700">{c.email ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-700">
                    {SOURCE_TAG_LABELS[c.sourceTag]}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                      {PIPELINE_STAGE_LABELS[c.pipelineStage]}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        className="inline-flex min-h-[28px] min-w-[36px] items-center justify-center rounded px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:underline"
                      >
                        Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(c.id)}
                        className="inline-flex min-h-[28px] min-w-[36px] items-center justify-center rounded px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 hover:underline"
                      >
                        Xóa
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
            <span>Tổng: {total} khách hàng</span>
            <div className="space-x-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded border px-2 py-1 disabled:opacity-50"
              >
                Trước
              </button>
              <span>Trang {page}</span>
              <button
                type="button"
                disabled={page * 20 >= total}
                onClick={() => setPage((p) => p + 1)}
                className="rounded border px-2 py-1 disabled:opacity-50"
              >
                Sau
              </button>
            </div>
          </div>
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl space-y-4"
          >
            <h2 className="text-lg font-semibold text-slate-900">
              {editingId ? "Cập nhật khách hàng" : "Thêm khách hàng mới"}
            </h2>
            {formError && (
              <div className="rounded bg-red-50 px-3 py-2 text-xs text-red-700">
                {formError}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Họ tên *
              </label>
              <input
                required
                value={formFullName}
                onChange={(e) => setFormFullName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Số điện thoại (VN)
                </label>
                <input
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  placeholder="0912345678"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Email
                </label>
                <input
                  type="email"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Nguồn khách
                </label>
                <select
                  value={formSource}
                  onChange={(e) =>
                    setFormSource(e.target.value as CustomerSourceTag)
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {CUSTOMER_SOURCE_TAGS.map((s) => (
                    <option key={s} value={s}>
                      {SOURCE_TAG_LABELS[s]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Giai đoạn
                </label>
                <select
                  value={formStage}
                  onChange={(e) =>
                    setFormStage(e.target.value as CustomerPipelineStage)
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {CUSTOMER_PIPELINE_STAGES.map((s, idx) => {
                    const editingRecord = editingId
                      ? items.find((c) => c.id === editingId)
                      : null;
                    const currentIdx = editingRecord
                      ? CUSTOMER_PIPELINE_STAGES.indexOf(editingRecord.pipelineStage)
                      : -1;
                    const isTerminal =
                      editingRecord?.pipelineStage === "WON" ||
                      editingRecord?.pipelineStage === "LOST";
                    const isAllowed =
                      !editingRecord ||
                      s === editingRecord.pipelineStage ||
                      (!isTerminal && (s === "LOST" || idx === currentIdx + 1));
                    return (
                      <option key={s} value={s} disabled={!isAllowed}>
                        {PIPELINE_STAGE_LABELS[s]}
                        {!isAllowed && idx < currentIdx
                          ? " (đã qua)"
                          : !isAllowed && idx > currentIdx + 1
                            ? " (chưa tới bước)"
                            : ""}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Khu vực quan tâm
              </label>
              <input
                value={formLocation}
                onChange={(e) => setFormLocation(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Ghi chú
              </label>
              <textarea
                rows={3}
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {submitting ? "Đang lưu..." : "Lưu"}
              </button>
            </div>
          </form>
        </div>
      )}

      {detail && (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">
                {detail.fullName}
              </h3>
              <p className="text-sm text-slate-600">
                {detail.phone ?? "Chưa có SĐT"} ·{" "}
                {detail.email ?? "Chưa có email"} ·{" "}
                {SOURCE_TAG_LABELS[detail.sourceTag]}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={detail.pipelineStage}
                onChange={(e) =>
                  void handleStageChange(
                    detail.id,
                    e.target.value as CustomerPipelineStage,
                  )
                }
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              >
                {CUSTOMER_PIPELINE_STAGES.map((s) => (
                  <option key={s} value={s}>
                    {PIPELINE_STAGE_LABELS[s]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setDetail(null)}
                className="rounded border px-2 py-1 text-xs"
              >
                Đóng
              </button>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <h4 className="mb-2 text-sm font-semibold text-slate-800">
              Bất động sản liên kết ({detail.linkedProperties.length})
            </h4>
            <form
              onSubmit={handleAddPropertyLink}
              className="mb-3 flex flex-wrap gap-2"
            >
              <input
                value={newPropId}
                onChange={(e) => setNewPropId(e.target.value)}
                placeholder="ID bất động sản..."
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
              <select
                value={newLinkStatus}
                onChange={(e) =>
                  setNewLinkStatus(e.target.value as CustomerPropertyStatus)
                }
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              >
                {CUSTOMER_PROPERTY_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {LINK_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm text-white"
              >
                Liên kết BĐS
              </button>
            </form>
            {detail.linkedProperties.length === 0 ? (
              <p className="text-xs text-slate-500">
                Chưa có bất động sản nào được liên kết.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200">
                {detail.linkedProperties.map((lp) => (
                  <li
                    key={lp.id}
                    className="flex items-center justify-between py-2 text-sm"
                  >
                    <div>
                      <span className="font-medium">
                        {lp.propertyCode ?? lp.propertyId} —{" "}
                        {lp.propertyTitle ?? "Không rõ tiêu đề"}
                      </span>
                      {lp.propertyDeleted && (
                        <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-xs text-red-700">
                          Đã xóa
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={lp.status}
                        onChange={async (e) => {
                          await updateCustomerPropertyLink(
                            detail.id,
                            lp.propertyId,
                            {
                              status: e.target.value as CustomerPropertyStatus,
                            },
                          );
                          await openDetail(detail.id);
                        }}
                        className="rounded border border-slate-300 px-2 py-1 text-xs"
                      >
                        {CUSTOMER_PROPERTY_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {LINK_STATUS_LABELS[s]}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={async () => {
                          await unlinkCustomerProperty(
                            detail.id,
                            lp.propertyId,
                          );
                          await openDetail(detail.id);
                        }}
                        className="text-xs text-red-600 hover:underline"
                      >
                        Gỡ
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <CustomerFollowUpTabs customerId={detail.id} />
        </div>
      )}
    </PageContainer>
  );
}
