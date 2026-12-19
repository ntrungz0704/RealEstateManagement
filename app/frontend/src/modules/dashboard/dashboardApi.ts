export interface DashboardSummary {
  kpis: {
    activeProperties: number;
    activeCustomers: number;
    todayAppointments: number;
    overdueTasks: number;
  };
  propertyByAvailability: Array<{ status: string; count: number }>;
  upcomingAppointments: Array<{
    id: string;
    customerId: string;
    customerName: string | null;
    customerDeleted: boolean;
    propertyId: string;
    propertyCode: string | null;
    propertyTitle: string | null;
    propertyDeleted: boolean;
    scheduledAt: string;
    status: string;
  }>;
  attentionTasks: Array<{
    id: string;
    customerId: string;
    customerName: string | null;
    customerDeleted: boolean;
    title: string;
    dueAt: string | null;
    priority: string;
    isOverdue: boolean;
  }>;
  recentInteractions: Array<{
    id: string;
    customerId: string;
    customerName: string | null;
    customerDeleted: boolean;
    type: string;
    content: string;
    createdAt: string;
  }>;
  sectionErrors: Partial<
    Record<
      | "kpis"
      | "propertyByAvailability"
      | "upcomingAppointments"
      | "attentionTasks"
      | "recentInteractions",
      string
    >
  >;
}

export async function fetchDashboardSummary(): Promise<DashboardSummary> {
  const res = await fetch("/api/v1/dashboard/summary?tzOffsetMinutes=420", {
    credentials: "include",
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as {
      error?: { message?: string };
    };
    throw new Error(
      body.error?.message ?? `Không thể tải tổng quan (${res.status})`,
    );
  }
  return (await res.json()) as DashboardSummary;
}
