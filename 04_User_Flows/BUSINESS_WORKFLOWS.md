# BUSINESS WORKFLOWS — Luồng nghiệp vụ tổng thể & Xử lý ngoại lệ

> **Phiên bản:** v1.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Proposed (Đồng bộ với [PRD.md](file:///e:/RealEstateManagement/02_Product_Requirements/PRD.md) v1.0, [BUSINESS_RULES.md](file:///e:/RealEstateManagement/02_Product_Requirements/BUSINESS_RULES.md) v1.0 và [SITEMAP.md](file:///e:/RealEstateManagement/03_Information_Architecture/SITEMAP.md) v1.0)

---

## 1. Luồng nghiệp vụ 1: Vòng đời Nguồn hàng BĐS (Supply Lifecycle)

Bao gồm: Thu thập (Thủ công / Excel-CSV / Crawler) → Chuẩn hóa dữ liệu → Phát hiện trùng lặp → Xác minh BĐS → Đưa vào kho sẵn sàng tìm kiếm & ghép nối.

```mermaid
flowchart TD
    A["Nguồn dữ liệu (Source Profile)"] --> B1["Nhập thủ công (PROP-003)"]
    A --> B2["Import Excel/CSV (COLL-002)"]
    A --> B3["Website Crawler (COLL-003)"]

    B1 --> C["Chuẩn hóa dữ liệu (VND, diện tích, địa chỉ)"]
    B2 --> C
    B3 --> C

    C --> D{"Kiểm tra trùng lặp (Duplicate Detection)"}
    D -- "Không trùng" --> E["Lưu hồ sơ BĐS mới (PROP-002)"]
    D -- "Độ tin cậy rất cao" --> F["Tự động gộp & giữ vết nguồn"]
    D -- "Nghi ngờ trùng" --> G["Hàng đợi duyệt trùng (COLL-004)"]

    G --> H{"Người dùng duyệt (COLL-005)"}
    H -- "Xác nhận gộp" --> F
    H -- "Giữ riêng biệt" --> E

    F --> I["Xác minh BĐS (Tổng thể & Theo nhóm)"]
    E --> I
    I --> J["Kho BĐS sẵn sàng (PROP-001)"]
    J --> K["Quét định kỳ (Crawler)"]
    K -- "Phát hiện thay đổi" --> L["Tạo cảnh báo (NOTI-001 / DASH-001)"]
    L --> M["Người dùng kiểm chứng & tự cập nhật"]
```

---

## 2. Luồng nghiệp vụ 2: Vòng đời Khách hàng & Ghép nối BĐS (Demand & Matching Lifecycle)

Bao gồm: Tiếp nhận khách hàng → Lưu nhu cầu → Property Matching → Shortlist / Giới thiệu BĐS → Xem nhà & Phản hồi → Lưu lịch sử tương tác.

```mermaid
flowchart TD
    A["Tiếp nhận khách hàng (CRM-003 / CRM-004)"] --> B["Lưu nhu cầu chi tiết (CRM-002)"]
    B --> C["Tự động Property Matching (CRM-002)"]
    C --> D{"Có BĐS phù hợp?"}
    D -- "Có" --> E["Thêm vào Shortlist / So sánh (SHRT-002)"]
    D -- "Không / Ít" --> F["Tìm kiếm nâng cao hoặc nới lỏng tiêu chí (PROP-001)"]
    F --> E
    E --> G["Giới thiệu BĐS cho khách (REC-001)"]
    G --> H["Ghi nhận tương tác & nhắc việc (INT-001)"]
    H --> I["Khách xem nhà & Phản hồi (CRM-002)"]
    I -- "Chưa ưng / Đổi nhu cầu" --> B
    I -- "Quan tâm / Thương lượng" --> J["Cập nhật Customer Pipeline (CRM-002)"]
```

---

## 3. Phân tích Edge Cases (Tình huống ngoại lệ)

| Mã EC | Tình huống ngoại lệ | Ảnh hưởng nghiệp vụ | Cách hệ thống xử lý | Màn hình / Quy tắc liên quan |
|---|---|---|---|---|
| **EC-01** | **Dữ liệu import thiếu trường** | File Excel/CSV thiếu cột bắt buộc (ví dụ: tiêu đề/địa chỉ) hoặc một số dòng bị trống. | Kiểm tra trước khi lưu; báo rõ số dòng bị thiếu trường, cho phép nhập các dòng hợp lệ và xuất/hiển thị danh sách dòng lỗi để người dùng bổ sung. | `COLL-002`, `FR-COLL-01` |
| **EC-02** | **Dữ liệu sai định dạng** | Giá chứa ký tự lạ (ví dụ *"8 tỷ 2"* thay vì số), diện tích âm, ngày tháng sai chuẩn VN. | Cố gắng chuẩn hóa an toàn (ví dụ quy đổi đơn vị tiền tệ chuẩn hóa nếu nhận diện được) và hiển thị bản xem trước; nếu không thể chuyển đổi thì đánh dấu lỗi dòng đó, không lưu dữ liệu rác. | `COLL-002`, `PROP-003`, `BR-PROP-05` |
| **EC-03** | **Property trùng lặp** | Cùng một BĐS được nhập từ 2 nguồn khác nhau hoặc import lại file cũ. | Chạy `Duplicate Detection`: chỉ tự động gộp khi độ tin cậy rất cao (giữ vết cả 2 nguồn và ghi lịch sử); trường hợp chưa chắc chắn đưa vào `COLL-004` chờ người dùng so sánh (`COLL-005`) và quyết định. | `COLL-004`, `COLL-005`, `BR-COLL-04` |
| **EC-04** | **Crawler không lấy được dữ liệu** | Website nguồn đổi cấu trúc HTML, chặn IP, bật CAPTCHA hoặc mất mạng. | Ghi nhận trạng thái chạy thất bại kèm lý do cụ thể trong lịch sử chạy (`COLL-001` & `SRC-002`), tạo thông báo lỗi nhẹ, **không** làm treo hay ảnh hưởng dữ liệu cục bộ. | `COLL-003`, `COLL-001`, `NFR-REL-01` |
| **EC-05** | **URL không hợp lệ** | Người dùng dán link sai định dạng, link chết (404) hoặc link không thuộc nguồn hỗ trợ. | Kiểm tra định dạng URL ngay khi nhập; nếu URL lỗi/404 hoặc không bóc tách được thì báo lỗi rõ ràng và gợi ý nhập thủ công (`PROP-003`). | `COLL-003`, `FR-COLL-02` |
| **EC-06** | **BĐS thay đổi giá** | Chủ nhà/nguồn đăng tăng hoặc giảm giá bán/thuê. | Nếu phát hiện qua crawler định kỳ: chỉ tạo cảnh báo (`NOTI-001`), không tự ghi đè trạng thái thực tế. Khi người dùng cập nhật giá trên `PROP-002`: ghi nhận giá cũ → giá mới vào Lịch sử thay đổi (`BR-PROP-03`) và tự động phản ánh khi chạy lại Matching. | `PROP-002`, `NOTI-001`, `BR-PROP-03`, `BR-PROP-04` |
| **EC-07** | **BĐS không còn khả dụng** | Tin gốc bị gỡ hoặc chủ nhà báo đã bán/ngưng bán. | Nếu tin gốc bị gỡ: crawler chỉ tạo cảnh báo (`BR-PROP-04`). Khi người dùng xác nhận và đổi trạng thái sang không khả dụng: BĐS bị loại khỏi kết quả `Property Matching` mới nhưng **vẫn giữ nguyên** trong lịch sử `Recommendation` của các khách hàng trước đó. | `PROP-002`, `CRM-002`, `NFR-DATA-01` |
| **EC-08** | **Khách hàng thay đổi nhu cầu** | Khách đổi khu vực, tăng/giảm ngân sách hoặc đổi loại hình BĐS. | Người dùng cập nhật nhu cầu trên `CRM-002`; hệ thống lưu lại (nên ghi chú mốc thay đổi trong tương tác) và tự động tính lại danh sách `Property Matching` theo nhu cầu mới. | `CRM-002`, `FR-CRM-01`, `FR-MATCH-01` |
| **EC-09** | **Không có BĐS phù hợp** | Chạy Matching hoặc tìm kiếm nâng cao trả về 0 kết quả khớp hoàn toàn. | Hiển thị trạng thái trống rõ ràng, gợi ý các BĐS gần khớp (nới lỏng khoảng giá/diện tích) hoặc nút mở nhanh tìm kiếm nâng cao (`PROP-001`) / thêm BĐS mới (`PROP-003`). | `CRM-002`, `PROP-001`, `FR-MATCH-01` |
| **EC-10** | **Một BĐS được giới thiệu cho nhiều khách** | Nhiều khách hàng cùng quan tâm một căn nhà đẹp. | Hỗ trợ đầy đủ quan hệ N–N (`BR-CRM-03`): cho phép giới thiệu 1 BĐS cho nhiều khách độc lập; tab *Khách hàng liên quan* trên `PROP-002` hiển thị danh sách tất cả khách đã được giới thiệu kèm trạng thái xem nhà/phản hồi của từng người. | `PROP-002`, `CRM-002`, `REC-001`, `BR-CRM-03` |

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Xây dựng 2 sơ đồ luồng nghiệp vụ tổng thể (Mermaid) và phân tích 10 tình huống ngoại lệ (Edge Cases). |
