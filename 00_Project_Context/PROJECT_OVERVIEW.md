# PROJECT OVERVIEW — Real Estate CRM & Property Source Management

> **Phiên bản:** v1.1  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Confirmed (Đã đồng bộ toàn bộ quyết định `OQ-01`–`OQ-10` và `OQ-MATCH-01/02`)

---

## 1. Thông tin chung về dự án `[Confirmed]`

- **Tên dự án:** Real Estate CRM & Property Source Management
- **Loại hệ thống:** Web Application nội bộ (Internal Web Application)
- **Đối tượng sử dụng:** Một người quản lý bất động sản duy nhất (Single-user)
- **Mục tiêu cốt lõi:** Xây dựng nền tảng tập trung giúp người quản lý bất động sản quản lý hiệu quả nguồn hàng, chuẩn hóa dữ liệu bất động sản, theo dõi khách hàng và ghép nối nhu cầu nhanh chóng.

### Trọng tâm sản phẩm (Core Focus) `[Confirmed]`
1. Quản lý nguồn hàng bất động sản.
2. Quản lý hồ sơ bất động sản.
3. Thu thập, chuẩn hóa và xác minh dữ liệu.
4. Quản lý khách hàng và nhu cầu.
5. Tìm kiếm bất động sản phù hợp với khách hàng.
6. Quản lý lịch sử tư vấn và giới thiệu bất động sản.

### Tầm nhìn sản phẩm & Phạm vi triển khai hiện tại `[Confirmed — OQ-03]`
- **Hai trụ cột dài hạn của sản phẩm (Product Vision):**
  1. **Property Source Management** (Quản lý nguồn hàng bất động sản).
  2. **Marketing Operations** (Vận hành marketing bất động sản).
- **Ưu tiên phát triển hiện tại (Core MVP):** Hoàn thiện **Property Source Management + CRM Core** trước.
- **Giai đoạn mở rộng (Future Scope):** **Marketing Operations** và **Transaction Management** sẽ được phát triển ở các giai đoạn tiếp theo sau khi Core MVP hoàn thành.

---

## 2. Nguyên tắc sản phẩm (Product Principles) `[Confirmed]`

| Nguyên tắc | Mô tả |
|---|---|
| **Free-first** | Ưu tiên sử dụng công cụ miễn phí và mã nguồn mở (open-source). |
| **Local-first** | Ưu tiên chạy trực tiếp trên máy tính cá nhân của người dùng. |
| **Single-user** | Thiết kế cho một tài khoản quản lý duy nhất. |
| **Vietnamese-first** | Giao diện, dữ liệu và trải nghiệm mặc định bằng tiếng Việt. |
| **Desktop-first** | Ưu tiên tối ưu trải nghiệm trên màn hình máy tính (desktop). |
| **International design direction** | Tham khảo tiêu chuẩn thẩm mỹ và trải nghiệm từ các sản phẩm SaaS quốc tế. |
| **Modular architecture** | Thiết kế theo các module độc lập, dễ bảo trì và có khả năng mở rộng trong tương lai. |

---

## 3. Phạm vi MVP đã chốt (MVP Scope) `[Confirmed]`

| STT | Module | Chức năng chính |
|---|---|---|
| 1 | **Property Management** | Quản lý hồ sơ BĐS, nguồn hàng, trạng thái, xác minh |
| 2 | **Data Collection** | Nhập thủ công, Excel/CSV, crawler khả thi |
| 3 | **Source Management** | Quản lý nguồn, độ tin cậy, lịch sử thu thập |
| 4 | **Property Search** | Tìm kiếm nâng cao, bộ lọc, tìm kiếm ngôn ngữ tự nhiên |
| 5 | **Customer CRM** | Hồ sơ khách hàng, nhu cầu, nguồn khách |
| 6 | **Property Matching** | Tự động tìm BĐS phù hợp với nhu cầu khách |
| 7 | **Recommendation** | Quản lý BĐS đã giới thiệu, lịch sử phản hồi |
| 8 | **Interaction History** | Lưu lịch sử liên hệ và tương tác |
| 9 | **Shortlist** | Yêu thích, danh sách BĐS và so sánh |
| 10 | **Dashboard** | Tổng quan nguồn hàng, khách hàng và công việc cần xử lý |
| 11 | **Backup** | Sao lưu và khôi phục dữ liệu |
| 12 | **Notification** | Thông báo và nhắc việc cơ bản |

---

## 4. Quy trình tổng thể & Cấu trúc thư mục dự án `[Confirmed]`

Dự án được triển khai tuần tự theo 11 giai đoạn:

1. `00_Project_Context/` — Project Context: Thiết lập bối cảnh và quy tắc làm việc.
2. `01_Product_Discovery/` — Product Discovery: Tổng hợp quyết định và câu hỏi mở.
3. `02_Product_Requirements/` — PRD: Đặc tả yêu cầu sản phẩm, quy tắc nghiệp vụ, phạm vi MVP.
4. `03_Information_Architecture/` — Information Architecture: Sitemap, điều hướng, cấu trúc module.
5. `04_User_Flows/` — User Flow: Luồng nghiệp vụ và luồng người dùng.
6. `05_Data_Architecture/` — Data Architecture: Domain model, ERD, từ điển dữ liệu.
7. `06_Functional_Specification/` — Functional Specification: Đặc tả chi tiết từng nhóm chức năng.
8. `07_UX_Design/` — UX Specification: Đặc tả trải nghiệm, danh mục màn hình, wireframe.
9. `08_UI_Design_System/` — UI Design System: Định hướng thiết kế, design tokens, đặc tả component.
10. `09_MVP_Planning/` — MVP Planning: Backlog sản phẩm, tiêu chí nghiệm thu, lộ trình triển khai.
11. `10_Technical_Architecture/` — Technical Architecture: Tech stack, kiến trúc hệ thống, bảo mật, triển khai.

---

## 5. Trạng thái câu hỏi mở `[Resolved]`

Toàn bộ các câu hỏi mở ban đầu (`OQ-01` đến `OQ-10` và `OQ-MATCH-01/02`) đã được Project Owner chốt chính thức và ghi nhận tại [DISCOVERY_DECISIONS.md](file:///e:/RealEstateManagement/01_Product_Discovery/DISCOVERY_DECISIONS.md) và [OPEN_QUESTIONS.md](file:///e:/RealEstateManagement/01_Product_Discovery/OPEN_QUESTIONS.md).

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.1 | 2026-12-17 | Đồng bộ Product Vision hai trụ cột (`OQ-03`) và cập nhật trạng thái hoàn tất giải quyết câu hỏi mở. |
| v1.0 | 2026-12-17 | Khởi tạo tài liệu tổng quan dự án từ thông tin đầu vào của Project Owner. |
