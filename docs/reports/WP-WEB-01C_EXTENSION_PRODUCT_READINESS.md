# WP-WEB-01C — Browser Extension Product Readiness Report

## 1. Hiện trạng Extension (`app/extension/`)
Extension **RealEstate CRM — Local Listing Collector** (Manifest V3) đã được hoàn thiện thành sản phẩm có thể cài đặt trực tiếp (Load unpacked) trên Chrome và Edge mà không cần chỉnh sửa thủ công mã nguồn.

### Cấu trúc thư mục cuối cùng
```text
app/extension/
├── manifest.json          # Manifest V3, quyền tối thiểu (activeTab, scripting), khai báo 3 icon chuẩn
├── background.js          # Service Worker kết nối local backend (allowlist exact origin)
├── adapters.js            # Adapter theo từng website (nhatot.com, nha.chotot.com, batdongsan.com.vn)
├── popup.html             # Giao diện popup tiếng Việt chuyên nghiệp với 6 trạng thái
├── popup.js               # Logic nhận diện, trích xuất, validate trường, TQ-01, confirm-create/link, mở hồ sơ BĐS
├── icons/
│   ├── icon16.png         # 16x16 PNG
│   ├── icon48.png         # 48x48 PNG
│   └── icon128.png        # 128x128 PNG
└── README.md              # Hướng dẫn cài đặt, cập nhật, cấu hình ALLOWED_EXTENSION_IDS & bảo mật
```

## 2. Các chức năng đã hoàn thiện (Source Code & Automated Tests PASS)
- **Manifest V3 hợp lệ** với 3 icon chuẩn (`16`, `48`, `128px`) và quyền tối thiểu (`activeTab`, `scripting`; không có `cookies`, `history`, `<all_urls>`).
- **Nhận diện website tự động** khi mở popup (`Detecting` → `Sẵn sàng`), **không tự trích xuất hàng loạt** nếu chưa có thao tác bấm nút của người dùng.
- **Adapter riêng theo từng website:** `nhatot.com`, `nha.chotot.com`, `batdongsan.com.vn` (dễ mở rộng thêm website mới mà không sửa popup/backend pipeline).
- **6 trạng thái UX rõ ràng:** `Sẵn sàng` (Ready), `Đang nhận diện` (Detecting), `Đang trích xuất` (Extracting), `Cần kiểm tra / Cần xác nhận` (Review Required), `Đã gửi` (Submitted), `Lỗi` (Error).
- **Preview & Chỉnh sửa đầy đủ:** Tiêu đề (có validate bắt buộc theo từng trường), Giá, Diện tích, Địa chỉ, Loại giao dịch, Loại hình BĐS, Mô tả, Số ảnh (mặc định fail-closed `PERMISSION_REQUIRED`), và danh sách cảnh báo thiếu trường.
- **Tích hợp Canonical Ingestion đầy đủ:** `extension-ingest` (TQ-01 duplicate detection) → `confirm-create` (tạo BĐS mới với idempotency key) / `confirm-link` (liên kết BĐS trùng, không ghi đè) → nút **Mở hồ sơ BĐS trong RealEstate CRM** (`chrome.tabs.create`).
- **Bảo mật:** `ALLOWED_BACKEND_ORIGINS` exact allowlist trong `background.js`, fail-closed `ALLOWED_EXTENSION_IDS` & `ADAPTER_HOST_MISMATCH` trên backend.

## 3. Các chức năng chưa kiểm chứng thực tế / Giới hạn
- **Kiểm thử thực tế trên trình duyệt Chrome/Edge (`G5`):** Chưa thực hiện (cần Project Owner cài Load unpacked và chạy UAT-01..UAT-07).
- **Batdongsan.com.vn server-side fetch:** Bị Cloudflare chặn (`ANTI_BOT_CHALLENGE`); Extension là kênh hợp lệ trên trình duyệt người dùng đang mở tin (không vượt rào bảo mật).

## 4. Kết quả kiểm thử tự động
- Backend typecheck, 26/26 backend ingestion/security/adapter/extension tests, Manifest V3 & 3 PNG icons test, Frontend typecheck, 52/52 frontend tests, và Frontend production build: **PASS**.

## 5. Hướng dẫn cài đặt & cập nhật dành cho người dùng
1. Mở `chrome://extensions` (Chrome) hoặc `edge://extensions` (Edge) → bật **Developer mode**.
2. Chọn **Load unpacked** → trỏ tới `E:\RealEstateManagement\app\extension`.
3. Sao chép **Extension ID** → thêm `ALLOWED_EXTENSION_IDS=<extension-id>` vào `app/backend/.env` → khởi động lại backend (`npm.cmd run dev --workspace=app/backend`).
4. Khi có bản cập nhật mới sau `git pull`, vào `chrome://extensions` và bấm nút **Reload (↻)** trên thẻ Extension.

## 6. Trạng thái Git & PR #32
- **Branch:** `fix/wp-web-01c-r2-complete-ingestion`
- **PR #32:** **OPEN** (không merge cho tới khi hoàn thành `G5` physical UAT; zero production DB/backup mutations; zero deployment).
