# DISCOVERY DECISIONS — Bản tổng hợp quyết định Product Discovery (Finalized)

> **Phiên bản:** v2.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Confirmed (Đã hợp nhất toàn bộ quyết định `OQ-01`–`OQ-10`, `OQ-MATCH-01/02` và Approved Tech Stack từ Project Owner)

---

## 1. Product Positioning & Marketing Vision `[Confirmed — OQ-03]`
- **Định vị:** Internal Real Estate Management Platform (Single-user, Local-first, Free-first, Vietnamese-first, Desktop-first).
- **Hai trụ cột dài hạn (Product Vision):** (1) **Property Source Management** và (2) **Marketing Operations**.
- **Vai trò CRM:** Nghiệp vụ hỗ trợ và kết nối nguồn hàng với khách hàng.
- **Ưu tiên phát triển hiện tại:** Hoàn thiện **Property Source Management + CRM Core** trước; **Marketing Operations** và **Transaction Management** phát triển ở các giai đoạn tiếp theo.

## 2. Property Management, Availability, Verification & Media `[Confirmed — OQ-02, OQ-05, OQ-09]`
- **Loại hình giao dịch:** Hỗ trợ cả **`SALE`** (Bán) và **`RENT`** (Cho thuê); giá bán/thuê biểu diễn và kiểm tra theo đúng ngữ cảnh nghiệp vụ.
- **Loại hình BĐS mặc định (12 loại, mở rộng được qua dữ liệu/cấu hình, không hardcode):**
  - *Nhà ở:* Nhà phố, Nhà riêng, Nhà trong hẻm, Căn hộ chung cư, Biệt thự.
  - *Đất:* Đất nền, Đất thổ cư, Đất nông nghiệp.
  - *Thương mại:* Mặt bằng kinh doanh, Văn phòng.
  - *Công nghiệp:* Kho xưởng.
  - *Khác:* Bất động sản khác.
- **Cấu trúc hồ sơ:** Trường cố định, Notes, Custom Fields, Lịch sử thay đổi quan trọng.
- **Hai chiều trạng thái độc lập (`OQ-09`):**
  - **Property Availability (6 trạng thái):** `Mới thu thập`, `Đang bán`, `Đang cho thuê`, `Tạm ngưng`, `Đã giao dịch`, `Không khả dụng`.
  - **Verification Status (4 trạng thái):** `Chưa xác minh`, `Đang xác minh`, `Đã xác minh`, `Cần xác minh lại`.
  - **6 Nhóm xác minh:** Địa chỉ/vị trí • Giá bán/thuê • Diện tích/đặc điểm • Pháp lý • Ảnh/hiện trạng • Chủ/nguồn.
  - *Nguyên tắc:* BĐS có thể đang bán/cho thuê khi vẫn chưa xác minh; không được sinh trạng thái mâu thuẫn với `TransactionType`.
- **Property Media & Documents trong MVP (`OQ-02`):** Nhiều ảnh BĐS, xem ảnh trong hồ sơ BĐS, upload PDF & tài liệu cơ bản, phân loại ảnh/tài liệu. Lưu file thực tế trong **thư mục dữ liệu cục bộ tách biệt**, lưu metadata & đường dẫn tham chiếu trong SQLite (không lưu binary trực tiếp trong SQLite).

## 3. Data Collection, Duplicate Detection & Website Crawler `[Confirmed — OQ-07, OQ-08]`
- **Kênh thu thập:** Nhập thủ công, Excel/CSV, Website Crawler.
- **Duplicate Detection (`OQ-07`):**
  - *High confidence:* Tự động gộp. *Medium confidence:* Cảnh báo & yêu cầu người dùng xác nhận. *Low confidence:* Giữ riêng.
  - Bảo toàn mọi `SourceRecord`, lưu lịch sử gộp, hỗ trợ **Undo Merge**, không bao giờ ghi đè dữ liệu đã xác minh bằng dữ liệu crawler chưa xác minh.
  - Xem xét đa trường (địa chỉ, đặc điểm, giá, nguồn/liên hệ, URL, tiêu đề, mô tả); giá không phải tiêu chí duy nhất.
- **Website Crawler (`OQ-08`):** Kiến trúc local-first nâng cao hỗ trợ nhiều website qua adapter riêng, nhập URL thủ công, crawl trang danh sách nơi được phép, quét định kỳ phát hiện thay đổi & thông báo, lịch sử job & theo dõi lỗi, hàng đợi (queue), giới hạn concurrency/tài nguyên, pause/resume/cancel job, cấu hình trạng thái từng website. Tuân thủ nghiêm ToS, không vượt CAPTCHA/anti-bot, không tự kết luận BĐS đã bán.

## 4. Natural Language Search & Property Matching `[Confirmed — OQ-06, OQ-MATCH-01, OQ-MATCH-02]`
- **Natural Language Search (`OQ-06`):** Dùng **Local Vietnamese rule-based parser** (không AI API, không Local LLM). Luồng 4 bước: Nhập câu tiếng Việt → Chuyển thành bộ lọc có cấu trúc → Người dùng xem & xác nhận → Thực thi tìm kiếm. Kiến trúc sẵn sàng mở rộng AI sau này.
- **Property Matching (`OQ-MATCH-01`, `OQ-MATCH-02`):**
  - **NO SCORING IN MVP** (không điểm %, không trọng số, không ngưỡng điểm 70/40).
  - Sử dụng **lọc theo điều kiện (condition-based filtering)** theo `CustomerRequirement` (tôn trọng `SALE`/`RENT`) và giải thích điều kiện khớp minh bạch.
  - **Over-Budget Tolerance:** Trong ngân sách = *Normal Match*; Vượt tối đa `<= 10%` và `> 10%` đến `<= 20%` = *Near Match* (hiển thị rõ giá thực tế & chênh lệch); Vượt `> 20%` = loại khỏi Near Match mặc định.

## 5. Customer CRM `[Confirmed — OQ-01]`
- **MVP bao gồm:** Customer Pipeline 7 bước (`New` → `Contacted` → `Qualified` → `Property Suggested` → `Viewing Scheduled` → `Negotiation` → `Won`/`Lost`, cập nhật thủ công), `ViewingAppointment` cơ bản, `Task` & `Reminder` cơ bản, `Interaction History`, nguồn khách nhập thủ công (dropdown/tag), `PropertyRecommendation` (quan hệ N–N), `Shortlist`.
- **Loại khỏi MVP:** Tích hợp Facebook/Zalo, Calendar nâng cao, Automation nâng cao.

## 6. Backup, Authentication, Localization & Tech Stack `[Confirmed — OQ-04, OQ-10]`
- **Backup MVP:** Tự động hàng ngày, Backup thủ công ngay, chọn thư mục cục bộ, cấu hình retention & tự động dọn bản cũ, Restore có kiểm tra toàn vẹn. Google Drive nằm ngoài MVP.
- **Auth MVP:** 1 tài khoản username/password cục bộ (không Google login, không multi-user), băm mật khẩu an toàn.
- **Localization (`OQ-04`):** MVP 100% tiếng Việt, chuẩn bị sẵn kiến trúc i18n/translation keys, không có nút chuyển ngôn ngữ; tiếng Anh thuộc Future Scope.
- **Approved Tech Stack:** React + TypeScript + Vite + Tailwind CSS + Radix UI/shadcn + TanStack Table | Node.js + TypeScript + Fastify (Modular Monolith) | SQLite (WAL + FTS5) + Drizzle ORM | ExcelJS + PapaParse | Cheerio + Playwright (khi cần & được phép) | Local Vietnamese rule-based parser.

## 7. Future Scope `[Confirmed]`
- **Marketing Operations:** AI content, Templates, AI Content QA, Media Library nâng cao, bài viết (`Draft`/`Ready`/`Published`/`Archived`), ghi nhận tương tác thủ công & Marketing Analytics.
- **Transaction Management:** Giao dịch mua/bán/thuê, chi phí/doanh thu/lợi nhuận & hoa hồng.
- **Documents nâng cao:** Versioning, Sharing, tham chiếu đa hồ sơ.
- **Khác:** Tiếng Anh, Google Drive Backup, tích hợp Facebook/Zalo/Maps.

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v2.0 | 2026-12-17 | Hợp nhất toàn bộ quyết định `OQ-01`–`OQ-10`, `OQ-MATCH-01/02` và Approved Tech Stack. |
| v1.0 | 2026-12-17 | Tổng hợp ban đầu các quyết định Product Discovery. |
