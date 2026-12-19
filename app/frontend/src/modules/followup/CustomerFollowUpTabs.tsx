import { useCallback, useEffect, useState } from "react";
import {
  APPOINTMENT_STATUSES,
  APPOINTMENT_STATUS_LABELS,
  INTERACTION_TYPES,
  INTERACTION_TYPE_LABELS,
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  createAppointment,
  createInteraction,
  createTask,
  deleteInteraction,
  listAppointments,
  listInteractions,
  listTasks,
  updateAppointment,
  updateTask,
  type AppointmentItem,
  type AppointmentStatus,
  type InteractionItem,
  type InteractionType,
  type TaskItem,
  type TaskPriority,
} from "./followupApi";

export function CustomerFollowUpTabs({ customerId }: { customerId: string }) {
  const [tab, setTab] = useState<"interactions" | "appointments" | "tasks">(
    "interactions",
  );
  const [interactions, setInteractions] = useState<InteractionItem[]>([]);
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [intType, setIntType] = useState<InteractionType>("PHONE_CALL");
  const [intContent, setIntContent] = useState("");

  const [apptPropId, setApptPropId] = useState("");
  const [apptWhen, setApptWhen] = useState("");

  const [taskTitle, setTaskTitle] = useState("");
  const [taskPriority, setTaskPriority] = useState<TaskPriority>("MEDIUM");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [iRes, aRes, tRes] = await Promise.all([
        listInteractions(customerId),
        listAppointments({ customerId }),
        listTasks({ customerId }),
      ]);
      setInteractions(iRes.items ?? []);
      setAppointments(aRes.items ?? []);
      setTasks(tRes.items ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể tải dữ liệu follow-up.",
      );
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleAddInteraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!intContent.trim()) return;
    await createInteraction(customerId, {
      type: intType,
      content: intContent.trim(),
    });
    setIntContent("");
    await loadAll();
  };

  const handleDeleteInteraction = async (interactionId: string) => {
    if (!window.confirm("Bạn có chắc muốn xóa vĩnh viễn tương tác này?"))
      return;
    await deleteInteraction(customerId, interactionId);
    await loadAll();
  };

  const handleAddAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apptPropId.trim() || !apptWhen) return;
    await createAppointment({
      customerId,
      propertyId: apptPropId.trim(),
      scheduledAt: new Date(apptWhen).toISOString(),
    });
    setApptPropId("");
    setApptWhen("");
    await loadAll();
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    await createTask({
      title: taskTitle.trim(),
      customerId,
      priority: taskPriority,
    });
    setTaskTitle("");
    await loadAll();
  };

  return (
    <div className="border-t border-slate-200 pt-4 space-y-4">
      <div className="flex gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setTab("interactions")}
          className={`rounded px-3 py-1.5 text-xs font-medium ${tab === "interactions" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700"}`}
        >
          Lịch sử tương tác ({interactions.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("appointments")}
          className={`rounded px-3 py-1.5 text-xs font-medium ${tab === "appointments" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700"}`}
        >
          Lịch hẹn xem nhà ({appointments.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("tasks")}
          className={`rounded px-3 py-1.5 text-xs font-medium ${tab === "tasks" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700"}`}
        >
          Công việc & Nhắc việc ({tasks.length})
        </button>
      </div>

      {error && (
        <div className="rounded bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}
      {loading && <p className="text-xs text-slate-500">Đang tải...</p>}

      {tab === "interactions" && (
        <div className="space-y-3">
          <form
            onSubmit={handleAddInteraction}
            className="flex flex-wrap gap-2"
          >
            <select
              value={intType}
              onChange={(e) => setIntType(e.target.value as InteractionType)}
              className="rounded border border-slate-300 px-2 py-1 text-xs"
            >
              {INTERACTION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {INTERACTION_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
            <input
              value={intContent}
              onChange={(e) => setIntContent(e.target.value)}
              placeholder="Nội dung tương tác..."
              className="flex-1 rounded border border-slate-300 px-2 py-1 text-xs"
            />
            <button
              type="submit"
              className="rounded bg-slate-900 px-3 py-1 text-xs text-white"
            >
              Ghi tương tác
            </button>
          </form>
          {interactions.length === 0 ? (
            <p className="text-xs text-slate-500">Chưa có lịch sử tương tác.</p>
          ) : (
            <ul className="divide-y divide-slate-200 text-xs">
              {interactions.map((i) => (
                <li key={i.id} className="flex justify-between py-2">
                  <div>
                    <span className="font-semibold">
                      [{INTERACTION_TYPE_LABELS[i.type]}]
                    </span>{" "}
                    {i.content}
                    {i.propertyDeleted && (
                      <span className="ml-2 rounded bg-red-100 px-1 text-red-700">
                        Đã xóa
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteInteraction(i.id)}
                    className="text-red-600 hover:underline"
                  >
                    Xóa
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === "appointments" && (
        <div className="space-y-3">
          <form
            onSubmit={handleAddAppointment}
            className="flex flex-wrap gap-2"
          >
            <input
              value={apptPropId}
              onChange={(e) => setApptPropId(e.target.value)}
              placeholder="ID BĐS..."
              className="rounded border border-slate-300 px-2 py-1 text-xs"
            />
            <input
              type="datetime-local"
              value={apptWhen}
              onChange={(e) => setApptWhen(e.target.value)}
              className="rounded border border-slate-300 px-2 py-1 text-xs"
            />
            <button
              type="submit"
              className="rounded bg-slate-900 px-3 py-1 text-xs text-white"
            >
              Đặt lịch hẹn
            </button>
          </form>
          {appointments.length === 0 ? (
            <p className="text-xs text-slate-500">Chưa có lịch hẹn nào.</p>
          ) : (
            <ul className="divide-y divide-slate-200 text-xs">
              {appointments.map((a) => (
                <li
                  key={a.id}
                  className="flex items-center justify-between py-2"
                >
                  <div>
                    <span className="font-medium">
                      {a.propertyCode ?? a.propertyId}
                    </span>{" "}
                    · {new Date(a.scheduledAt).toLocaleString("vi-VN")}
                    {a.propertyDeleted && (
                      <span className="ml-2 rounded bg-red-100 px-1 text-red-700">
                        Đã xóa
                      </span>
                    )}
                  </div>
                  <select
                    value={a.status}
                    onChange={async (e) => {
                      await updateAppointment(a.id, {
                        status: e.target.value as AppointmentStatus,
                      });
                      await loadAll();
                    }}
                    className="rounded border border-slate-300 px-2 py-1 text-xs"
                  >
                    {APPOINTMENT_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {APPOINTMENT_STATUS_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === "tasks" && (
        <div className="space-y-3">
          <form onSubmit={handleAddTask} className="flex flex-wrap gap-2">
            <input
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Tiêu đề công việc..."
              className="flex-1 rounded border border-slate-300 px-2 py-1 text-xs"
            />
            <select
              value={taskPriority}
              onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
              className="rounded border border-slate-300 px-2 py-1 text-xs"
            >
              {TASK_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {TASK_PRIORITY_LABELS[p]}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="rounded bg-slate-900 px-3 py-1 text-xs text-white"
            >
              Thêm việc
            </button>
          </form>
          {tasks.length === 0 ? (
            <p className="text-xs text-slate-500">Chưa có công việc nào.</p>
          ) : (
            <ul className="divide-y divide-slate-200 text-xs">
              {tasks.map((t) => (
                <li
                  key={t.id}
                  className="flex items-center justify-between py-2"
                >
                  <span
                    className={
                      t.status === "DONE" ? "line-through text-slate-400" : ""
                    }
                  >
                    [{TASK_PRIORITY_LABELS[t.priority]}] {t.title}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await updateTask(t.id, {
                        status: t.status === "OPEN" ? "DONE" : "OPEN",
                      });
                      await loadAll();
                    }}
                    className="rounded border px-2 py-0.5 text-xs"
                  >
                    {t.status === "OPEN" ? "Hoàn thành" : "Mở lại"}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
