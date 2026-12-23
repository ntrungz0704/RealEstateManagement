export const INTERACTION_TYPES = [
  "PHONE_CALL",
  "MESSAGE",
  "MEETING",
  "NOTE",
  "OTHER",
] as const;
export type InteractionType = (typeof INTERACTION_TYPES)[number];

export const INTERACTION_TYPE_LABELS: Record<InteractionType, string> = {
  PHONE_CALL: "Cuộc gọi",
  MESSAGE: "Tin nhắn",
  MEETING: "Gặp mặt",
  NOTE: "Ghi chú",
  OTHER: "Khác",
};

export const APPOINTMENT_STATUSES = [
  "SCHEDULED",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  SCHEDULED: "Đã lên lịch",
  COMPLETED: "Đã hoàn thành",
  CANCELLED: "Đã hủy",
  NO_SHOW: "Khách không đến",
};

export const TASK_STATUSES = ["OPEN", "DONE"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ["LOW", "MEDIUM", "HIGH"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  LOW: "Thấp",
  MEDIUM: "Trung bình",
  HIGH: "Cao",
};

export interface InteractionItem {
  id: string;
  customerId: string;
  propertyId: string | null;
  propertyCode: string | null;
  propertyTitle: string | null;
  propertyDeleted: boolean;
  type: InteractionType;
  content: string;
  occurredAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppointmentItem {
  id: string;
  customerId: string;
  customerName: string | null;
  customerDeleted: boolean;
  propertyId: string;
  propertyCode: string | null;
  propertyTitle: string | null;
  propertyDeleted: boolean;
  scheduledAt: string;
  status: AppointmentStatus;
  notes: string | null;
}

export interface TaskItem {
  id: string;
  customerId: string;
  customerName: string | null;
  customerDeleted: boolean;
  propertyId: string | null;
  propertyCode: string | null;
  propertyTitle: string | null;
  propertyDeleted: boolean;
  title: string;
  description: string | null;
  dueAt: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  completedAt: string | null;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const hasBody = init?.body !== undefined && !(init.body instanceof FormData);
  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers: {
      ...(hasBody ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
    };
    throw new Error(body.error?.message ?? `Yêu cầu thất bại (${res.status})`);
  }
  return (await res.json()) as T;
}

export function listInteractions(customerId: string) {
  return requestJson<{ items: InteractionItem[]; total: number }>(
    `/api/v1/customers/${customerId}/interactions`,
  );
}

export function createInteraction(
  customerId: string,
  payload: {
    type: InteractionType;
    content: string;
    propertyId?: string | null;
  },
) {
  return requestJson<InteractionItem>(
    `/api/v1/customers/${customerId}/interactions`,
    { method: "POST", body: JSON.stringify(payload) },
  );
}

export function deleteInteraction(customerId: string, interactionId: string) {
  return requestJson<{ deleted: boolean }>(
    `/api/v1/customers/${customerId}/interactions/${interactionId}`,
    { method: "DELETE" },
  );
}

export function listAppointments(params: {
  customerId?: string;
  status?: AppointmentStatus;
}) {
  const qs = new URLSearchParams();
  if (params.customerId) qs.set("customerId", params.customerId);
  if (params.status) qs.set("status", params.status);
  return requestJson<{ items: AppointmentItem[]; total: number }>(
    `/api/v1/appointments?${qs.toString()}`,
  );
}

export function createAppointment(payload: {
  customerId: string;
  propertyId: string;
  scheduledAt: string;
  notes?: string | null;
}) {
  return requestJson<AppointmentItem>("/api/v1/appointments", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateAppointment(
  id: string,
  payload: {
    status?: AppointmentStatus;
    scheduledAt?: string;
    notes?: string | null;
  },
) {
  return requestJson<AppointmentItem>(`/api/v1/appointments/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function listTasks(params: {
  customerId?: string;
  status?: TaskStatus;
  overdueOnly?: boolean;
  dueTodayOnly?: boolean;
}) {
  const qs = new URLSearchParams();
  if (params.customerId) qs.set("customerId", params.customerId);
  if (params.status) qs.set("status", params.status);
  if (params.overdueOnly) qs.set("overdueOnly", "true");
  if (params.dueTodayOnly) qs.set("dueTodayOnly", "true");
  return requestJson<{ items: TaskItem[]; total: number }>(
    `/api/v1/tasks?${qs.toString()}`,
  );
}

export function createTask(payload: {
  title: string;
  customerId: string;
  propertyId?: string | null;
  dueAt?: string | null;
  priority?: TaskPriority;
}) {
  return requestJson<TaskItem>("/api/v1/tasks", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateTask(
  id: string,
  payload: { status?: TaskStatus; title?: string; priority?: TaskPriority },
) {
  return requestJson<TaskItem>(`/api/v1/tasks/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}
