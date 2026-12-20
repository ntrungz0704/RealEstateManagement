# HƯỚNG DẪN SỬ DỤNG — REAL ESTATE MANAGEMENT (DOC-01A)

- **Phiên bản tài liệu:** 1.0 (MVP)
- **Ngày cập nhật:** 2026-12-21
- **Đối tượng sử dụng:** Môi giới bất động sản độc lập tại Việt Nam (single-user, vận hành cục bộ trên máy tính cá nhân).

---

## 1. Giới thiệu sản phẩm
**RealEstateManagement** là hệ thống quản lý vận hành môi giới bất động sản cá nhân (local-first, miễn phí, không phụ thuộc cloud bắt buộc). Hệ thống hỗ trợ khép kín quy trình:
`Nguồn hàng → Thu thập / Import → Kho BĐS → Khách hàng → Shortlist → Lịch hẹn & Lịch xem thực tế → Giao dịch (Deals) → Tài chính & Hoa hồng → Sao lưu & Khôi phục`.

## 2. Thiết lập lần đầu & Đăng nhập
1. Mở trình duyệt tại `http://127.0.0.1:5173`.
2. **Lần đầu sử dụng:** Hệ thống hiển thị màn hình khởi tạo tài khoản duy nhất (Single-user). Nhập tên đăng nhập và mật khẩu mạnh (khuyến nghị ≥ 8 ký tự, có chữ hoa, số, ký tự đặc biệt).
3. **Các lần sau:** Đăng nhập bằng tài khoản đã tạo. Hệ thống có cơ chế khóa tạm thời sau 5 lần nhập sai liên tiếp để chống dò mật khẩu.
4. Có thể đổi mật khẩu tại `/settings/account` (nhấn vào tên tài khoản trên thanh Topbar).

## 3. Điều hướng & Tổng quan (`/`)
- **Sidebar bên trái:** Chứa 10 mục chính chia làm 4 nhóm: *Điều hành* (`Tổng quan`), *Nguồn hàng* (`Kho BĐS`, `Shortlist & So sánh`, `Thu thập dữ liệu`, `Nguồn hàng`), *Khách hàng* (`Khách hàng`, `Lịch xem BĐS`, `Giao dịch (Deals)`, `Tài chính & Hoa hồng`), và *Hệ thống* (`Cài đặt & Sao lưu`).
- **Topbar:** Chứa Breadcrumb, nút **Tìm kiếm toàn hệ thống (`Ctrl+K`)**, nút **+ Tạo mới**, chuông thông báo (tự làm mới mỗi 30 giây từ `/api/v1/dashboard/summary`), và nút **Đăng xuất**.
- **Tổng quan (`/`):** Hiển thị KPI thực tế từ cơ sở dữ liệu SQLite (tổng BĐS, BĐS đã xác minh, khách hàng, lịch hẹn/nhắc việc sắp tới, giao dịch đang xử lý).

## 4. Quản lý Nguồn hàng (`/sources`)
- Tạo và phân loại các nguồn hàng (VD: *Đầu chủ cá nhân*, *Website công khai*, *Thiên Khôi*...) kèm điểm tin cậy và ghi chú.
- **Nguyên tắc:** `Nguồn hàng (Source)` tách biệt với `Bất động sản (Property)` và `Bản ghi nguồn (Source Record)`.

## 5. Thu thập dữ liệu từ 1 URL công khai (`/collection`)
Hệ thống chỉ hỗ trợ **1 URL công khai mỗi lần** (theo quyết định OD-08-02):
1. Dán đường dẫn `http://` hoặc `https://` của tin đăng công khai vào ô nhập URL.
2. Bấm **Quét URL**. Hệ thống kiểm tra bảo mật (chặn SSRF/IP nội bộ), trích xuất tiêu đề, giá, diện tích, địa chỉ và chạy bộ phát hiện trùng lặp **TQ-01** (`HIGH` / `MEDIUM` / `LOW`).
3. **Bắt buộc rà soát (Human Review):** Kiểm tra, chỉnh sửa lại các trường trích xuất. Hệ thống **không tự động tải ảnh**, **không tự động ghi đè** BĐS đã có.
4. Bấm **Xác nhận tạo BĐS mới** hoặc **Liên kết vào BĐS hiện có** (chỉ gắn vết nguồn, không ghi đè dữ liệu bạn đã chỉnh sửa thủ công).

## 6. Nhập & Xuất Excel / CSV (`/collection/import` & `/properties`)
- **Nhập Excel/CSV (`/collection/import`):** Hỗ trợ file `.xlsx` và `.csv` (bao gồm định dạng 29 cột Thiên Khôi và định dạng bảng chuẩn). Quy trình gồm: Tải file → Ánh xạ cột → Xem trước & kiểm tra dòng lỗi → Xác nhận nhập theo lô 200 dòng. Các dòng trùng `(source_id, source_code)` mặc định được **BỎ QUA (SKIP)** để bảo vệ dữ liệu bạn đã chỉnh sửa.
- **Xuất Excel (`/properties` → nút `Xuất Excel`):**
  - **Mặc định:** File Excel xuất ra **không bao gồm thông tin cá nhân nhạy cảm (PII)** như tên và số điện thoại đầu chủ (theo OD-DATA-06).
  - **Tùy chọn kèm PII:** Nếu cần xuất kèm thông tin liên hệ đầu chủ, bạn phải tự tích chọn ô xác nhận PII, đọc cảnh báo bảo mật và bấm xác nhận. Chính sách này được kiểm soát trực tiếp ở backend.

## 7. Quản lý Kho BĐS & Tìm kiếm (`/properties`, `/properties/:id`)
- **Tìm kiếm ngôn ngữ tự nhiên 4 bước (PBI-008):**
  1. Nhập câu tiếng Việt (VD: *"nhà phố quận 7 dưới 8 tỷ"*) vào ô *Tìm kiếm ngôn ngữ tự nhiên*.
  2. Bấm **Phân tích** để xem trước các chip điều kiện nhận diện (hệ thống **chưa tự chạy tìm kiếm**).
  3. Gỡ bỏ các chip không mong muốn nếu cần.
  4. Bấm **Xác nhận & Tìm kiếm** để lọc danh sách (hoặc chuyển sang tìm toàn văn FTS5 nếu không có tiêu chí cấu trúc).
- **Tìm kiếm nhanh & Bộ lọc:** Hỗ trợ tìm không phân biệt dấu tiếng Việt theo tiêu đề, mã `BDS-*`, địa chỉ, cùng bộ lọc loại giao dịch, loại hình, Phường/Xã, khoảng giá, diện tích, nguồn hàng và phân trang.
- **Chi tiết BĐS (`/properties/:id`):** Xem và chỉnh sửa thông tin, quản lý ảnh, xác minh nguồn, xem lịch sử thay đổi (`property_history`).
- **Đăng tin MKT:** Bấm nút **Đăng tin** trên từng dòng BĐS để soạn nhanh nội dung cho Facebook, Zalo, Chợ Tốt, Batdongsan.com.vn theo 4 tệp khách và sao chép 1 click.

## 8. Quản lý Khách hàng & Shortlist (`/customers`, `/shortlist`)
- **Khách hàng (`/customers`):** Lưu họ tên, SĐT, email, giai đoạn chăm sóc, ngân sách, loại hình, diện tích, khu vực mong muốn. Trong hồ sơ khách có sẵn lịch sử tương tác, lịch hẹn xem nhà và danh sách nhắc việc.
- **Shortlist & So sánh (`/shortlist`):** Lưu các căn BĐS tiềm năng để so sánh song song giá, đơn giá/m², diện tích, ghi chú. Xóa khỏi Shortlist không làm xóa BĐS hay khách hàng.

## 9. Lịch hẹn & Lịch xem thực tế (`/customers`, `/viewings`)
- **Nguyên tắc:** `Lịch hẹn (Appointment)` khác với `Lượt xem thực tế (PropertyViewing)`.
- Hủy lịch hẹn (`CANCELLED`) hoặc khách không đến (`NO_SHOW`) **không tự động tạo** bản ghi lượt xem thực tế.
- Tại `/viewings`, ghi nhận các lượt dẫn khách đi xem thật kèm kết quả (`Quan tâm`, `Đang cân nhắc`, `Khách trả giá`, `Không phù hợp`), giá khách trả và hành động tiếp theo.

## 10. Vòng đời Giao dịch — Deals (`/deals`, `/deals/:id`)
- Trạng thái khởi đầu: `Đang thương lượng (NEGOTIATING)` → `Đã đặt cọc (DEPOSIT)` → `Đã ký hợp đồng (CONTRACTED)` → `Hoàn tất (COMPLETED)` (hoặc `Thất bại (LOST)` / `Đã hủy (CANCELLED)`).
- `LOST` / `CANCELLED` có thể mở lại về `NEGOTIATING` kèm lý do; `COMPLETED` là trạng thái kết thúc.
- Mọi thay đổi trạng thái đều được ghi nhận nối tiếp (append-only) trong `deal_history`.
- Thay đổi trạng thái Deal **không tự động đổi** trạng thái khả dụng của BĐS; tiền đặt cọc chỉ là thông tin tham chiếu.

## 11. Tài chính & Hoa hồng (`/finance`)
> **Lưu ý trạng thái:** Module này đang hiển thị nhãn `NOT ACCEPTED — PENDING WP-11C OWNER ACCEPTANCE` (đang trong giai đoạn kiểm soát trước nghiệm thu chính thức).

- **Thiết lập hoa hồng Deal:** Nhập tỷ lệ theo đơn vị `bps` số nguyên từ `0` đến `10000` (VD: `150 bps = 1.5%`). Công thức chuẩn: `Math.round((agreed_price_vnd * rate_bps) / 10000)`. Bắt buộc có `Giá chốt (agreed_price_vnd)` khi tính theo tỷ lệ (không tự lấy giá chào). Hỗ trợ nhập số tiền chia ngoài (`split_out_vnd`) không vượt tổng hoa hồng.
- **Đợt thu hoa hồng:** Ghi nhận từng đợt thực thu (không vượt số dư còn lại). Không cho phép xóa cứng đợt thu; nếu sai sót, dùng nút **Hủy** (nhập lý do ≥ 3 ký tự) để đánh dấu `VOIDED` và đảo bút toán sang `REVERSED`, bảo toàn nguyên vẹn lịch sử đối soát.
- **Sổ thu chi môi giới:** Ghi nhận chi phí quảng cáo, dẫn khách, văn phòng hoặc thu nhập khác. Tiền đặt cọc của Deal không được cộng vào dòng tiền môi giới. Các Deal `LOST`/`CANCELLED` không tính vào hoa hồng chờ thu, nhưng các đợt thu thực tế trước đó vẫn được giữ nguyên.

## 12. Sao lưu & Khôi phục (`/settings`)
- Bấm **Tạo bản sao lưu** để đóng gói toàn bộ database SQLite + thư mục media kèm manifest kiểm tra toàn vẹn (checksum).
- Có thể tải file `.zip` về lưu trữ ngoài máy, hoặc nhập lại file `.zip` để khôi phục.
- Trước khi khôi phục, hệ thống luôn tự động tạo **Safety Backup** và yêu cầu khởi động lại backend để hoàn tất an toàn.
