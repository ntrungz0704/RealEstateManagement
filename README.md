# Real Estate CRM & Property Source Management

> **Trạng thái hiện tại:** `Documentation Finalization — Pending Project Owner Sign-off`  
> *(Chưa triển khai mã nguồn ứng dụng; toàn bộ tài liệu 11 giai đoạn đã được hợp nhất theo các quyết định đã chốt.)*

---

## 1. Tổng quan sản phẩm (Product Overview)
**Real Estate CRM & Property Source Management** là một nền tảng quản lý bất động sản nội bộ dành cho một người quản lý duy nhất (**Single-user**), được thiết kế theo 7 nguyên tắc cốt lõi:
- **Local-first:** Chạy trực tiếp trên máy tính cá nhân (`127.0.0.1`), không yêu cầu thuê VPS/Cloud.
- **Free-first:** Ưu tiên công cụ miễn phí và mã nguồn mở.
- **Single-user:** Một tài khoản quản lý cục bộ (`username/password`), không RBAC phức tạp.
- **Vietnamese-first:** Giao diện 100% tiếng Việt trong MVP (sẵn sàng kiến trúc i18n cho tiếng Anh ở giai đoạn sau).
- **Desktop-first:** Phong cách *Professional Workspace (Hybrid Minimal + Data-rich)*, responsive.
- **International design direction:** Tham khảo tư duy của Attio, Linear, Notion, HubSpot.
- **Modular architecture:** Kiến trúc Modular Monolith dễ bảo trì và mở rộng.

## 2. Tầm nhìn sản phẩm (Product Vision)
Sản phẩm có **hai trụ cột dài hạn**:
1. **Property Source Management** (Quản lý nguồn hàng bất động sản).
2. **Marketing Operations** (Vận hành marketing bất động sản).

**Customer CRM** đóng vai trò kết nối nguồn hàng và nhu cầu khách hàng. Trong giai đoạn hiện tại, dự án ưu tiên hoàn thiện **Property Source Management + CRM Core** (MVP); **Marketing Operations** và **Transaction Management** sẽ được phát triển ở các giai đoạn tiếp theo.

## 3. Phạm vi MVP hiện tại (Core MVP Scope)
- **Property Management & Media:** Hồ sơ BĐS (`SALE`/`RENT`, 12 loại hình mở rộng qua cấu hình), 2 chiều trạng thái độc lập (6 Availability + 4 Verification & 6 nhóm xác minh), lịch sử thay đổi, nhiều ảnh BĐS & upload PDF/tài liệu cơ bản (lưu file cục bộ + metadata SQLite).
- **Data Collection & Crawler:** Nhập thủ công, Import Excel/CSV, Website Crawler local-first nâng cao (đa website qua adapter, queue, concurrency/resource limits, pause/resume/cancel, cảnh báo thay đổi định kỳ — tuân thủ ToS), Duplicate Detection (High/Medium/Low + Undo Merge, không ghi đè dữ liệu đã xác minh).
- **Source Management:** Source Profile, độ tin cậy, cấu hình trạng thái từng website crawler, lịch sử thu thập.
- **Property Search:** Tìm kiếm nâng cao, bộ lọc đa tiêu chí (`SALE`/`RENT`), Natural Language Search bằng **Local Vietnamese rule-based parser** theo luồng 4 bước.
- **Customer CRM:** Hồ sơ khách hàng, nhu cầu, nguồn khách thủ công (dropdown/tag), Customer Pipeline 7 bước, `ViewingAppointment` cơ bản, `Task` & `Reminder` cơ bản, `Interaction History`, `PropertyRecommendation` (N–N), `Shortlist` & so sánh.
- **Property Matching:** Lọc theo điều kiện (**NO SCORING**) + Over-Budget Tolerance (`<= 10%` và `> 10%–20%` = Near Match; `> 20%` loại mặc định).
- **Dashboard & Notification (Cơ bản):** Action Center & Notification Center.
- **Backup & Security:** Backup tự động hàng ngày, Backup thủ công ngay, chọn thư mục cục bộ, retention & tự động dọn bản cũ, Restore kiểm tra toàn vẹn; 1 tài khoản username/password cục bộ.

## 4. Approved Tech Stack
- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Radix UI / shadcn, TanStack Table.
- **Backend:** Node.js, TypeScript, Fastify (Modular Monolith).
- **Database & ORM:** SQLite (WAL mode, FTS5) + Drizzle ORM.
- **Data Import:** ExcelJS, PapaParse.
- **Crawler:** Cheerio, Playwright *(khi cần dynamic rendering và được phép theo ToS)*.
- **Natural Language Search:** Local Vietnamese rule-based parser.

## 5. Cấu trúc thư mục tài liệu (Documentation Directory)
- `00_Project_Context/` — Bối cảnh dự án & Quy tắc làm việc (`PROJECT_OVERVIEW.md`, `PROJECT_RULES.md`)
- `01_Product_Discovery/` — Quyết định đã chốt & Câu hỏi mở (`DISCOVERY_DECISIONS.md`, `OPEN_QUESTIONS.md`)
- `02_Product_Requirements/` — PRD, Quy tắc nghiệp vụ & Phạm vi MVP (`PRD.md`, `BUSINESS_RULES.md`, `MVP_SCOPE.md`)
- `03_Information_Architecture/` — Sitemap, Điều hướng & Cấu trúc Module (`SITEMAP.md`, `NAVIGATION.md`, `MODULE_STRUCTURE.md`)
- `04_User_Flows/` — Luồng nghiệp vụ, Ngoại lệ & 14 User Flows (`BUSINESS_WORKFLOWS.md`, `USER_FLOWS.md`)
- `05_Data_Architecture/` — Domain Model, ERD & Data Dictionary (`DOMAIN_MODEL.md`, `ERD.md`, `DATA_DICTIONARY.md`)
- `06_Functional_Specification/` — Đặc tả chức năng chi tiết (`PROPERTY_SPEC.md`, `SOURCE_SPEC.md`, `CUSTOMER_CRM_SPEC.md`, `MATCHING_SPEC.md`)
- `07_UX_Design/` — Đặc tả UX, Danh mục màn hình & 5 bộ Wireframe Low-fi (`UX_SPECIFICATION.md`, `SCREEN_INVENTORY.md`, `WIREFRAME/`)
- `08_UI_Design_System/` — Định hướng thiết kế, Design Tokens & 19 Components (`DESIGN_DIRECTION.md`, `DESIGN_TOKENS.md`, `COMPONENT_SPEC.md`)
- `09_MVP_Planning/` — Backlog, Acceptance Criteria & Roadmap (`PRODUCT_BACKLOG.md`, `ACCEPTANCE_CRITERIA.md`, `IMPLEMENTATION_ROADMAP.md`)
- `10_Technical_Architecture/` — Tech Stack, Kiến trúc hệ thống, Bảo mật & Triển khai (`TECH_STACK.md`, `SYSTEM_ARCHITECTURE.md`, `SECURITY.md`, `DEPLOYMENT.md`)
- `FINAL_PROJECT_AUDIT_REPORT.md` — Báo cáo kiểm toán tổng thể & bàn giao tài liệu.
