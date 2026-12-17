# BUSINESS RULES — Quy tắc nghiệp vụ hệ thống

> **Phiên bản:** v1.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Draft (Đồng bộ với `DISCOVERY_DECISIONS.md` v1.0 và `PRD.md` v1.0; các quy tắc gắn nhãn `[Proposed]` hoặc `[Open Question]` cần Project Owner xác nhận)

---

## 1. Quy tắc Property Management & Verification (`BR-PROP`)

| Mã quy tắc | Mô tả quy tắc nghiệp vụ | Trạng thái | Phạm vi |
|---|---|---|---|
| **BR-PROP-01** | Mỗi hồ sơ BĐS phải có cấu trúc gồm 3 lớp dữ liệu: **Trường cố định (Fixed Fields)**, **Ghi chú (Notes)** và **Trường tùy chỉnh (Custom Fields)**. | `[Confirmed]` | MVP |
| **BR-PROP-02** | Hồ sơ BĐS hỗ trợ xác minh ở 2 cấp độ: **xác minh tổng thể** và **xác minh theo từng nhóm thông tin**. | `[Confirmed]` | MVP |
| **BR-PROP-03** | Mọi thay đổi quan trọng trên hồ sơ BĐS (như giá, trạng thái, thông tin pháp lý, xác minh) phải được ghi nhận vào **Lịch sử thay đổi (Audit/Change History)** kèm thời điểm thay đổi. | `[Confirmed]` | MVP |
| **BR-PROP-04** | Hệ thống **không** tự động kết luận trạng thái thực tế của BĐS (ví dụ: đã bán/ngưng bán) chỉ dựa trên kết quả quét của crawler; mọi biến động từ crawler chỉ tạo **cảnh báo (Alert)** để người dùng kiểm tra và tự cập nhật. | `[Confirmed]` | MVP |
| **BR-PROP-05** | Giá BĐS mặc định lưu và hiển thị theo đơn vị tiền tệ **VND** và định dạng dữ liệu chuẩn Việt Nam. | `[Confirmed]` | MVP |
| **BR-PROP-06** | Danh sách trạng thái vòng đời BĐS và danh sách các nhóm thông tin xác minh cụ thể cần được chuẩn hóa trước khi thiết kế dữ liệu chi tiết *(tham chiếu OQ-09)*. | `[Open Question]` | MVP |

---

## 2. Quy tắc Data Collection & Duplicate Detection (`BR-COLL`)

| Mã quy tắc | Mô tả quy tắc nghiệp vụ | Trạng thái | Phạm vi |
|---|---|---|---|
| **BR-COLL-01** | Dữ liệu BĐS có thể được thu thập từ 3 kênh: **nhập thủ công**, **nhập từ file Excel/CSV**, và **Website Crawler**. | `[Confirmed]` | MVP |
| **BR-COLL-02** | Website Crawler phải hỗ trợ 2 chế độ: **nhập URL thủ công** và **quét tự động theo bộ lọc** (nếu nguồn mục tiêu khả thi về mặt kỹ thuật và chính sách). | `[Confirmed]` | MVP |
| **BR-COLL-03** | Mọi BĐS mới đưa vào hệ thống đều phải qua bước kiểm tra **Duplicate Detection** (phát hiện trùng lặp). | `[Confirmed]` | MVP |
| **BR-COLL-04** | **Quy tắc gộp trùng lặp:** Chỉ tự động gộp khi độ tin cậy trùng lặp **rất cao**; mọi trường hợp chưa chắc chắn phải đưa về hàng đợi chờ người dùng xác nhận thủ công (không tự ý ghi đè dữ liệu). | `[Confirmed]` | MVP |
| **BR-COLL-05** | Khi gộp BĐS trùng lặp, hệ thống phải giữ lại liên kết với các nguồn (Source) đã cung cấp dữ liệu và ghi nhận vào lịch sử thay đổi để đảm bảo truy vết. | `[Proposed]` | MVP |
| **BR-COLL-06** | Ngưỡng định lượng cho mức *"độ tin cậy rất cao"* và bộ trường so khớp trùng lặp cần được Project Owner xác nhận *(tham chiếu OQ-07)*. | `[Open Question]` | MVP |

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
| **BR-CRM-02** | **Customer Pipeline chuẩn** gồm các giai đoạn: `New` → `Contacted` → `Qualified` → `Property Suggested` → `Viewing Scheduled` → `Negotiation` → `Won` / `Lost`. *(Cần xác nhận áp dụng đủ 7 bước ngay trong MVP hay rút gọn — tham chiếu OQ-01)*. | `[Confirmed / OQ-01]` | MVP |
| **BR-CRM-03** | Quan hệ giữa Khách hàng và BĐS là **nhiều–nhiều (N–N)**: một khách hàng có thể quan tâm nhiều BĐS, và một BĐS có thể được giới thiệu cho nhiều khách hàng. | `[Confirmed]` | MVP |
| **BR-CRM-04** | Mỗi lần giới thiệu BĐS cho khách hàng phải được ghi nhận trong **Recommendation History**, kèm theo lịch sử **xem nhà** và **phản hồi của khách hàng**. | `[Confirmed]` | MVP |
| **BR-CRM-05** | **Property Matching** tự động đối chiếu nhu cầu đã lưu của khách hàng với danh sách BĐS khả dụng trong hệ thống để đề xuất các BĐS phù hợp. | `[Confirmed]` | MVP |
| **BR-CRM-06** | Mọi tương tác liên hệ với khách hàng phải được lưu theo trình tự thời gian trong **Interaction History**. | `[Confirmed]` | MVP |
| **BR-CRM-07** | Người dùng có thể lưu danh sách **Shortlist** (yêu thích/danh sách chọn lọc) và so sánh song song các BĐS. | `[Confirmed]` | MVP |

---

## 5. Quy tắc Operation, Backup & Security (`BR-OPS`)

| Mã quy tắc | Mô tả quy tắc nghiệp vụ | Trạng thái | Phạm vi |
|---|---|---|---|
| **BR-OPS-01** | Hệ thống vận hành theo mô hình **Single-user** (1 tài khoản quản lý duy nhất), không yêu cầu phân quyền RBAC phức tạp. | `[Confirmed]` | MVP |
| **BR-OPS-02** | Dù là Single-user và Local-first, hệ thống **bắt buộc** có cơ chế xác thực (Authentication) và bảo vệ dữ liệu. | `[Confirmed]` | MVP |
| **BR-OPS-03** | Hệ thống phải hỗ trợ sao lưu dữ liệu (Backup) theo cả 2 hình thức: **tự động** và **thủ công**, đồng thời hỗ trợ **khôi phục dữ liệu (Restore)**. | `[Confirmed]` | MVP |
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
