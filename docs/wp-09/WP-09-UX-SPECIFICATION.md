# WP-09 — ĐẶC TẢ UX/UI (UX SPECIFICATION — FINAL)

- **Route `/settings`:** `SettingsPage` trong `PageContainer` + `PageHeader` ("Cài đặt — Sao lưu & Khôi phục").
- **Trạng thái bắt buộc:** Initial loading, Empty ("Chưa có bản sao lưu nào"), List loaded, Creating backup, Backup creation failed, Invalid backup badge, Restore confirmation dialog, Safety backup / Restore preparation pending, **Restart Required banner** ("Đã chuẩn bị khôi phục — Vui lòng khởi động lại ứng dụng để hoàn tất, không thực hiện thao tác dữ liệu trước khi khởi động lại"), Recovery failed banner (fail-closed), Exporting, Importing / Import validation failed.
- **Không có nút Xóa backup** (`OD-09-01`).
- **Responsive:** `1440px`..`360px` không tràn ngang, dialog vừa viewport mobile.