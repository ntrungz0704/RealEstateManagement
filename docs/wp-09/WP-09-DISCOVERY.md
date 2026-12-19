# WP-09 — KHẢO SÁT HIỆN TRẠNG (DISCOVERY)

## 1. Repository & Baseline
- **Repository:** `ntrungz0704/RealEstateManagement`
- **Main SHA:** `77f74682f34afde31bfe6e262c2bf6264b60a068`
- **Docs Branch:** `docs/wp-09-backup-restore-settings-specification`

## 2. Bảng kiểm kê hiện trạng WP-03 & `/settings` (VERIFIED)
| Area | Existing implementation | Gap for WP-09 |
|---|---|---|
| **Backup creation** | `BackupService.createBackup()` (`backup.service.ts`) dùng `VACUUM INTO` + copy media + SHA-256 manifest | Chưa có HTTP API (`backup.routes.ts` chưa tồn tại) |
| **Backup listing** | Chưa có | Cần service/API liệt kê các gói backup hợp lệ trong thư mục backup mặc định |
| **Backup metadata** | `backup.manifest.ts` đọc & xác thực `manifest.json` (generationId, schemaVersion, checksum) | Cần API trả metadata tóm tắt cho UI |
| **Backup validation** | `RestoreService.validateBackupPackage()` (`restore.service.ts`) | Đã có ở tầng service, cần gắn qua API |
| **Restore preparation** | `RestoreService.prepareRestore()` (`restore.service.ts`) tạo safety backup + staged restore + journal | Cần API `POST /api/v1/backups/restore` |
| **Startup recovery** | `buildApp()` (`app.ts:111`) gọi `recoverPendingRestore({ applyStagedRestore: true })` | Đã hoàn chỉnh; UI cần thông báo người dùng khởi động lại app |
| **Restore status feedback** | Chưa có API trạng thái restore pending | Cần API/response báo `restartRequired: true` |
| **Backup deletion** | Chưa có | Chờ Project Owner quyết định (`OD-09-01`) |
| **Settings UI** | `App.tsx:165` render `<PlaceholderPage screenId="SET-001" />` | Cần `SettingsPage` tại `/settings` |