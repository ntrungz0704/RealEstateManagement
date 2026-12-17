# BUSINESS RULES — Quy tắc nghiệp vụ hệ thống

> **Phiên bản:** v2.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Confirmed (Đã đồng bộ toàn bộ quyết định `OQ-01`–`OQ-10` và `OQ-MATCH-01/02`)

---

## 1. Quy tắc Property Management & Verification (`BR-PROP`)

| Mã quy tắc | Mô tả quy tắc nghiệp vụ | Trạng thái | Phạm vi |
|---|---|---|---|
| **BR-PROP-01** | Mỗi hồ sơ BĐS phải có cấu trúc gồm 3 lớp dữ liệu: **Trường cố định (Fixed Fields)**, **Ghi chú (Notes)** và **Trường tùy chỉnh (Custom Fields)**. | `[Confirmed]` | MVP |
| **BR-PROP-02** | Hồ sơ BĐS hỗ trợ xác minh ở 2 cấp độ: **xác minh tổng thể** và **xác minh theo từng nhóm thông tin**. | `[Confirmed]` | MVP |
| **BR-PROP-03** | Mọi thay đổi quan trọng trên hồ sơ BĐS (như giá, trạng thái, thông tin pháp lý, xác minh) phải được ghi nhận vào **Lịch sử thay đổi (Audit/Change History)** kèm thời điểm thay đổi. | `[Confirmed]` | MVP |
| **BR-PROP-04** | Hệ thống **không** tự động kết luận trạng thái thực tế của BĐS (ví dụ: đã bán/ngưng bán) chỉ dựa trên kết quả quét của crawler; mọi biến động từ crawler chỉ tạo **cảnh báo (Alert)** để người dùng kiểm tra và tự cập nhật. | `[Confirmed]` | MVP |
| **BR-PROP-05** | Giá BĐS mặc định lưu và hiển thị theo đơn vị tiền tệ **VND** và định dạng dữ liệu chuẩn Việt Nam. | `[Confirmed]` | MVP |
| **BR-PROP-06** | **Hai chiều trạng thái độc lập (`OQ-09`):** **Property Availability** gồm 6 trạng thái (`Mới thu thập`, `Đang bán`, `Đang cho thuê`, `Tạm ngưng`, `Đã giao dịch`, `Không khả dụng`) và **Verification Status** gồm 4 trạng thái (`Chưa xác minh`, `Đang xác minh`, `Đã xác minh`, `Cần xác minh lại`) với 6 nhóm xác minh (*Địa chỉ/vị trí, Giá bán/thuê, Diện tích/đặc điểm, Pháp lý, Ảnh/hiện trạng, Chủ/nguồn*). BĐS có thể đang bán/cho thuê khi vẫn chưa xác minh; Availability phải nhất quán với `TransactionType` (`SALE`/`RENT`). | `[Confirmed]` | MVP |
| **BR-PROP-07** | **Loại hình & Media (`OQ-02`, `OQ-05`):** Hỗ trợ `SALE` và `RENT` cùng 12 loại hình BĐS mặc định mở rộng qua cấu hình (không hardcode). Ảnh BĐS và tài liệu PDF/cơ bản lưu trong thư mục cục bộ tách biệt, chỉ lưu metadata/đường dẫn trong SQLite. | `[Confirmed]` | MVP |

---

## 2. Quy tắc Data Collection & Duplicate Detection (`BR-COLL`)

| Mã quy tắc | Mô tả quy tắc nghiệp vụ | Trạng thái | Phạm vi |
|---|---|---|---|
| **BR-COLL-01** | Dữ liệu BĐS có thể được thu thập từ 3 kênh: **nhập thủ công**, **nhập từ file Excel/CSV**, và **Website Crawler**. | `[Confirmed]` | MVP |
| **BR-COLL-02** | Website Crawler phải hỗ trợ 2 chế độ: **nhập URL thủ công** và **quét tự động theo bộ lọc** (nếu nguồn mục tiêu khả thi về mặt kỹ thuật và chính sách). | `[Confirmed]` | MVP |
| **BR-COLL-03** | Mọi BĐS mới đưa vào hệ thống đều phải qua bước kiểm tra **Duplicate Detection** (phát hiện trùng lặp). | `[Confirmed]` | MVP |
| **BR-COLL-04** | **Quy tắc gộp trùng lặp (`OQ-07`):** 3 mức — **High** (tự động gộp), **Medium** (cảnh báo & chờ người dùng xác nhận), **Low** (giữ riêng). Bảo toàn toàn bộ `SourceRecord`, lưu lịch sử gộp, hỗ trợ **Undo Merge**, và **không bao giờ ghi đè dữ liệu đã xác minh bằng dữ liệu crawler chưa xác minh**. | `[Confirmed]` | MVP |
| **BR-COLL-05** | Khi so khớp trùng lặp phải xem xét đa trường (địa chỉ, đặc điểm, giá, nguồn/liên hệ, URL, tiêu đề, mô tả); **giá không được là tiêu chí duy nhất**. | `[Confirmed]` | MVP |
| **BR-COLL-06** | Ngưỡng định lượng và công thức cụ thể cho mức `High / Medium / Low` phải được định nghĩa và kiểm chứng trước khi triển khai (`TQ-01`), không tự bịa số. | `[Open Question]` | MVP |

---

## 3. Quy tắc Source Management (`BR-SRC`)

| Mã quy tắc | Mô tả quy tắc nghiệp vụ | Trạng thái | Phạm vi |
|---|---|---|---|
| **BR-SRC-01** | Mỗi nguồn cung cấp BĐS (cá nhân, môi giới, website, file, API) được quản lý như một **Source Profile** độc lập. | `[Confirmed]` | MVP |
| **BR-SRC-02** | Source Profile phải lưu trữ **độ tin cậy của nguồn** và **lịch sử thu thập dữ liệu** từ nguồn đó. | `[Confirmed]` | MVP |
| **BR-SRC-03** | Một BĐS có thể liên kết với một hoặc nhiều nguồn thu thập (trường hợp cùng một BĐS xuất hiện trên nhiều nguồn và được gộp). | `[Proposed]` | MVP |

---

## 4. Quy tắc Customer CRM, Matching & Recommendation (`BR-CRM`)

| Mã quy tắc | Mô tả quy tắc nghiệp vụ | Trạng thái | Phạm vi |
|---|---|---|---|
| **BR-CRM-01** | Nguồn khách hàng hỗ trợ: **nhập thủ công**, **Excel/CSV**, và ghi nhận **từ các nền tảng**. | `[Confirmed]` | MVP |
| **BR-CRM-02** | **Customer Pipeline 7 bước (`OQ-01`):** `New` → `Contacted` → `Qualified` → `Property Suggested` → `Viewing Scheduled` → `Negotiation` → `Won` / `Lost` (cập nhật thủ công). Bao gồm `ViewingAppointment` cơ bản, `Task` & `Reminder` cơ bản trong MVP. | `[Confirmed]` | MVP |
| **BR-CRM-03** | Quan hệ giữa Khách hàng và BĐS là **nhiều–nhiều (N–N)**: một khách hàng có thể quan tâm nhiều BĐS, và một BĐS có thể được giới thiệu cho nhiều khách hàng. | `[Confirmed]` | MVP |
| **BR-CRM-04** | Mỗi lần giới thiệu BĐS cho khách hàng phải được ghi nhận trong **Recommendation History**, kèm theo lịch sử **xem nhà** và **phản hồi của khách hàng**. | `[Confirmed]` | MVP |
| **BR-CRM-05** | **Property Matching (`OQ-MATCH-01`, `OQ-MATCH-02`):** Sử dụng **lọc theo điều kiện (condition-based filtering — NO SCORING)** theo `CustomerRequirement` (tôn trọng `SALE`/`RENT`). **Over-Budget Tolerance:** Trong ngân sách = *Normal Match*; Vượt tối đa `<= 10%` và `> 10%–20%` = *Near Match*; Vượt `> 20%` = loại khỏi Near Match mặc định. Hiển thị rõ giá thực tế, chênh lệch và điều kiện khớp. | `[Confirmed]` | MVP |
| **BR-CRM-06** | Mọi tương tác liên hệ với khách hàng phải được lưu theo trình tự thời gian trong **Interaction History**. | `[Confirmed]` | MVP |
| **BR-CRM-07** | Người dùng có thể lưu danh sách **Shortlist** (yêu thích/danh sách chọn lọc) và so sánh song song các BĐS. | `[Confirmed]` | MVP |

---

## 5. Quy tắc Operation, Backup & Security (`BR-OPS`)

| Mã quy tắc | Mô tả quy tắc nghiệp vụ | Trạng thái | Phạm vi |
|---|---|---|---|
| **BR-OPS-01** | Hệ thống vận hành theo mô hình **Single-user** (1 tài khoản quản lý duy nhất), không yêu cầu phân quyền RBAC phức tạp. | `[Confirmed]` | MVP |
| **BR-OPS-02** | Dù là Single-user và Local-first, hệ thống **bắt buộc** có cơ chế xác thực (Authentication) và bảo vệ dữ liệu. | `[Confirmed]` | MVP |
| **BR-OPS-03** | **Backup MVP (`OQ-10`):** Hỗ trợ sao lưu **tự động hàng ngày** và **thủ công ngay**, chọn thư mục cục bộ, cấu hình retention & tự động dọn bản cũ, khôi phục (Restore) có kiểm tra toàn vẹn. Google Drive nằm ngoài MVP. | `[Confirmed]` | MVP |
| **BR-OPS-04** | Trước khi thực hiện thao tác khôi phục (Restore) đè lên dữ liệu hiện tại, hệ thống nên tạo một bản sao lưu an toàn tạm thời (Pre-restore snapshot) để tránh mất dữ liệu không thể đảo ngược. | `[Proposed]` | MVP |
| **BR-OPS-05** | **Dashboard** và **Notification** trong MVP chỉ triển khai ở mức hỗ trợ vận hành cần thiết (Action Center cơ bản, cảnh báo hệ thống, nhắc việc theo thời hạn). | `[Confirmed]` | MVP |

---

## 6. Quy tắc Future Scope (`BR-FUT`)

| Mã quy tắc | Mô tả quy tắc nghiệp vụ | Trạng thái | Phạm vi |
|---|---|---|---|
| **BR-FUT-01** | **Marketing Content:** AI chỉ đóng vai trò hỗ trợ tạo nội dung; người dùng bắt buộc kiểm tra, chỉnh sửa, sao chép và tự đăng lên các nền tảng bên ngoài (không tự động đăng bài). | `[Confirmed]` | Future |
| **BR-FUT-02** | **Marketing Workflow:** Bài viết tuân theo vòng đời trạng thái `Draft` → `Ready` → `Published` → `Archived`, được tự động lưu và hỗ trợ AI Content QA. | `[Confirmed]` | Future |
| **BR-FUT-03** | **Transaction Commission:** Hoa hồng giao dịch hỗ trợ tính theo **số tiền cố định** hoặc **tỷ lệ phần trăm (%)**; phải theo dõi đủ 3 trạng thái: **dự kiến**, **đã thanh toán**, và **còn phải thanh toán**. | `[Confirmed]` | Future |
| **BR-FUT-04** | **Documents:** Một tài liệu trong kho tài liệu tập trung có thể được tham chiếu từ nhiều hồ sơ khác nhau (BĐS, khách hàng, giao dịch) và phải hỗ trợ quản lý phiên bản. | `[Confirmed]` | Future |

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Khởi tạo danh mục quy tắc nghiệp vụ từ `DISCOVERY_DECISIONS.md` và `PRD.md`. |
