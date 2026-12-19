# WP-06 — THIẾT KẾ DỮ LIỆU & API CONTRACT

## 1. Nguồn dữ liệu hiện có
- `properties` (`deleted_at IS NULL`, `availability_status`, `verification_status`)
- `customers` (`deleted_at IS NULL`, `pipeline_stage`)
- `viewing_appointments` (`status`, `scheduled_at`, `customer_id`, `property_id`)
- `crm_tasks` (`status`, `due_at`, `priority`, `customer_id`)
- `customer_interactions` (`occurred_at`, `type`, `customer_id`)

## 2. API đề xuất (Read-Only Aggregation)
- **`GET /api/v1/dashboard/summary`** (`requireAuth`, `401` nếu chưa đăng nhập)
  - Query: `tzOffsetMinutes` (mặc định `420` cho `Asia/Ho_Chi_Minh`).
  - Response `200`:
    ```json
    {
      "kpis": {
        "activeProperties": 0,
        "activeCustomers": 0,
        "todayAppointments": 0,
        "overdueTasks": 0
      },
      "propertyByAvailability": [{ "status": "AVAILABLE", "count": 0 }],
      "upcomingAppointments": [],
      "attentionTasks": [],
      "recentInteractions": []
    }
    ```
  - Không thêm bảng mới; dùng index hiện có trên `properties`, `customers`, `viewing_appointments`, `crm_tasks`, `customer_interactions`.
