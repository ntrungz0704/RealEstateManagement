# Hướng Dẫn Thu Thập Dữ Liệu Bất Động Sản (RealEstateManagement)

Tài liệu này hướng dẫn sử dụng toàn bộ hệ thống thu thập dữ liệu bất động sản (Web Scanner, Browser Extension, Excel/CSV Import) thông qua pipeline **Canonical Ingestion** dùng chung.

---

## 1. Kiến trúc Canonical Ingestion
Mọi kênh thu thập (Web Scanner, Browser Extension, Excel/CSV) đều đi qua cùng một luồng chuẩn hóa:
`Thu thập (Collect) → Lưu nguyên bản (Preserve Raw) → Chuẩn hóa (Normalize) → Kiểm tra hợp lệ (Validate) → Lưu nguồn gốc (Provenance) → Phát hiện trùng lặp (TQ-01) → Người dùng duyệt (Human Review) → Xác nhận nhập kho (Confirm Import)`

- **Không bao giờ tự động ghi đè** bất động sản đã có hoặc dữ liệu môi giới đã chỉnh tay.
- **Không bịa dữ liệu thiếu** (không tự điền mặc định `SALE` hay `TOWNHOUSE` khi nguồn thiếu).
- **Bảo toàn nguồn gốc** (`source_records`) và lịch sử thay đổi (`property_history`).

---

## 2. Hướng dẫn sử dụng Web Scanner (`/collection`)
1. Mở trang **Thu thập dữ liệu** (`/collection`).
2. Dán URL tin đăng bất động sản công khai (HTTPS).
3. Nhấn **Thu thập & Xem trước**.
4. Hệ thống tự động chọn Adapter phù hợp (`NhaTotAdapter`, `BatdongsanAdapter`, hoặc `GenericHtmlAdapter`), trích xuất dữ liệu, kiểm tra trùng lặp TQ-01 và hiển thị bảng xem trước.
5. Chỉnh sửa thông tin nếu cần → chọn **Xác nhận tạo BĐS mới**, **Liên kết BĐS trùng**, hoặc **Xuất Excel (.xlsx)** (4 sheet: `Properties`, `Images`, `Source Evidence`, `Import Instructions`).

### Các website hỗ trợ & giới hạn
| Website | Adapter | Trạng thái & Lưu ý |
|---|---|---|
| **Nhà Tốt** (`nhatot.com`, `nha.chotot.com`) | `nhatot-v1` / `nhatot-ext-v1` | Hỗ trợ `__NEXT_DATA__` + HTML. Nếu máy chủ bị chặn kết nối, dùng Browser Extension. |
| **Batdongsan.com.vn** | `batdongsan-v1` / `batdongsan-ext-v1` | Quét trực tiếp từ server bị Cloudflare chặn (`ANTI_BOT_CHALLENGE`). **Khuyến nghị dùng Browser Extension** trên trình duyệt bạn đang mở tin. |
| **Website công khai khác** | `generic-html-v1` | Hỗ trợ trích xuất JSON-LD / OpenGraph / HTML cơ bản. |

---

## 3. Hướng dẫn cài đặt & sử dụng Browser Extension (Chrome / Edge)
1. Mở `chrome://extensions` (Chrome) hoặc `edge://extensions` (Edge).
2. Bật **Developer mode** (Chế độ dành cho nhà phát triển).
3. Chọn **Load unpacked** (Tải tiện ích đã giải nén) → chọn thư mục `E:\RealEstateManagement\app\extension`.
4. Sao chép **Extension ID** hiển thị trên thẻ Extension và khai báo vào biến môi trường backend `ALLOWED_EXTENSION_IDS=<extension-id>` (bắt buộc — backend mặc định **fail-closed** từ chối mọi Extension ID chưa đăng ký).
5. Đăng nhập vào ứng dụng RealEstate CRM tại `http://localhost:5173`.
6. Mở tin đăng trên `nhatot.com` hoặc `batdongsan.com.vn` → bấm biểu tượng Extension → **Trích xuất tin đăng này** → kiểm tra/chỉnh sửa → **Gửi về RealEstate CRM (Kiểm tra trùng)**.

### Mô hình xác thực & tin cậy của Extension
- `background.js` gửi yêu cầu tới đúng origin cục bộ được phép (`http://127.0.0.1:3001` hoặc `http://localhost:3001`) với `credentials: "include"` để đính kèm cookie phiên `HttpOnly` do trình duyệt quản lý tới backend cục bộ.
- Extension **không đọc** `document.cookie`, mật khẩu hay token của trang web bất động sản, và **không bao giờ** gửi cookie ra máy chủ bên ngoài.
- Backend yêu cầu đồng thời: phiên đăng nhập hợp lệ (`authGuard`), `Origin` bắt buộc (thiếu/sai định dạng → `403 FORBIDDEN_ORIGIN`), Extension ID nằm trong `ALLOWED_EXTENSION_IDS`, và tên miền `sourceUrl` khớp với `adapterId` (`ADAPTER_HOST_MISMATCH`).

---

## 4. Hướng dẫn nhập Excel / CSV (`/collection/import`)
- **Định dạng hỗ trợ:** `.xlsx`, `.csv` (UTF-8, hỗ trợ dấu phẩy trong ngoặc kép và tiếng Việt có dấu/không dấu).
- **Cột khuyến nghị (Template chuẩn):** `Tiêu đề`, `Loại giao dịch`, `Loại hình`, `Giá bán`, `Diện tích`, `Địa chỉ`, `Phường/Xã`, `Quận/Huyện`, `Tỉnh/Thành`, `Ghi chú`, `Link nguồn`, `Link ảnh` (nhiều URL cách nhau bằng `|`).
- **Hồ sơ mẫu (Mapping Profiles):** Hỗ trợ tự động nhận diện bộ 29 cột Thiên Khôi, file xuất từ Web Scanner (4 sheet), và bảng tính tiếng Việt/tiếng Anh thông dụng.
- **Xử lý lỗi & trùng lặp:** Mọi dòng lỗi được báo chi tiết theo số dòng; nhập lại cùng một file là **idempotent** (không tạo trùng, không ghi đè dữ liệu đã chỉnh sửa).

---

## 5. Chính sách quyền hình ảnh (Fail-Closed)
Một URL ảnh công khai (kể cả trả về HTTP 200) **không đồng nghĩa với quyền sử dụng**. Mọi ảnh phát hiện từ web/Excel mặc định mang trạng thái:
- `authorizationStatus = PERMISSION_REQUIRED`
- `displayPermission = PERMISSION_REQUIRED`
- `cachePermission = PERMISSION_REQUIRED`
- `retentionPermission = NOT_ALLOWED`
- `commercialReusePermission = NOT_ALLOWED`
- Chỉ ảnh do môi giới tự tải lên hoặc đã xác minh quyền mới được phép hiển thị và dùng cho Marketing.

---

## 6. Bảng mã lỗi & xử lý sự cố
| Mã lỗi | Ý nghĩa | Hướng xử lý |
|---|---|---|
| `ANTI_BOT_CHALLENGE` | Website bật Cloudflare/CAPTCHA | Mở tin trên trình duyệt và dùng Browser Extension hoặc Import Excel. |
| `CONNECTION_FAILED` | Lỗi mạng / TLS / không kết nối được | Kiểm tra kết nối Internet hoặc URL. |
| `FETCH_TIMEOUT` | Quá thời gian chờ | Thử lại sau hoặc dùng Browser Extension. |
| `HTTP_ACCESS_DENIED` | Website từ chối (HTTP 401/403) | Mở trên trình duyệt hoặc nhập thủ công. |
| `RATE_LIMITED` | Giới hạn tốc độ (HTTP 429) | Chờ vài phút rồi thử lại. |
| `PARSE_FAILED` | Không phân tích được cấu trúc HTML | Kiểm tra URL có phải trang chi tiết tin đăng không. |
| `FORBIDDEN_ORIGIN` | Origin không được phép gửi vào `extension-ingest` | Chỉ gọi từ Extension đã đăng ký hoặc `localhost`. |
| `ADAPTER_HOST_MISMATCH` | Adapter khai báo không khớp tên miền URL | Kiểm tra lại adapter trên Extension. |

---

## 7. Hướng dẫn dành cho lập trình viên
- **Thêm Website Adapter mới (Backend):** Implement `SiteAdapter` trong `app/backend/src/modules/collection/`, đăng ký trong `CollectionService` (`this.registry.register(...)`), và bổ sung unit/fixture tests.
- **Thêm Extension Adapter:** Bổ sung nhánh hostname trong `app/extension/adapters.js` và khai báo hostname tương ứng trong `ADAPTER_ALLOWED_HOSTS` của `collection.service.ts`.
- **Thêm Mapping Profile Excel:** Mở rộng từ điển alias trong `app/backend/src/modules/import/import.parser.ts` và thêm fixture test.
