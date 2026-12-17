# USER FLOWS — Chi tiết 14 Luồng người dùng cốt lõi (MVP)

> **Phiên bản:** v1.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Proposed (Đồng bộ với [PRD.md](file:///e:/RealEstateManagement/02_Product_Requirements/PRD.md) v1.0 và [SITEMAP.md](file:///e:/RealEstateManagement/03_Information_Architecture/SITEMAP.md) v1.0)

---

## Nhóm 1: Thu thập, Chuẩn hóa & Quản lý Nguồn hàng BĐS

### `UF-01` — Thu thập BĐS từ nhập thủ công
- **Flow ID:** `UF-01`
- **Flow Name:** Thu thập BĐS từ nhập thủ công
- **User Goal:** Nhập nhanh một hồ sơ BĐS mới vào kho dữ liệu kèm thông tin nguồn hàng.
- **Trigger:** Người dùng nhấn `+ Thêm BĐS` tại `PROP-001` hoặc chọn từ Quick Actions (`+ Tạo mới`).
- **Preconditions:** Người dùng đã đăng nhập (`AUTH-001`).
- **Main Steps:**
  1. Mở biểu mẫu tạo BĐS (`PROP-003`).
  2. Chọn hoặc tạo nhanh Source Profile liên quan.
  3. Nhập các trường cố định (tiêu đề, loại hình, địa chỉ, diện tích, giá VND, trạng thái...), Ghi chú (Notes) và Trường tùy chỉnh (Custom Fields).
  4. Nhấn *Lưu*.
  5. Hệ thống chuẩn hóa dữ liệu, kiểm tra trùng lặp và lưu hồ sơ mới.
  6. Điều hướng tới trang chi tiết `PROP-002` hoặc hiển thị thông báo thành công.
- **Alternative Paths:**
  - 5a. Phát hiện nghi ngờ trùng lặp → Hiển thị cảnh báo kèm danh sách BĐS tương tự; người dùng chọn *Mở so sánh & gộp* hoặc *Vẫn tạo mới*.
- **Error States:** Thiếu trường bắt buộc hoặc sai định dạng số/giá → Highlight lỗi ngay tại trường nhập liệu, không lưu.
- **Success Criteria:** Hồ sơ BĐS mới được lưu chính xác trong kho, hiển thị trên `PROP-001` và liên kết với Source Profile.

---

### `UF-02` — Import BĐS từ Excel/CSV
- **Flow ID:** `UF-02`
- **Flow Name:** Import BĐS từ file Excel/CSV
- **User Goal:** Nhập hàng loạt nhiều hồ sơ BĐS từ bảng tính có sẵn mà không phải gõ tay từng căn.
- **Trigger:** Người dùng mở `COLL-002` từ `COLL-001` hoặc Quick Actions.
- **Preconditions:** Có file `.xlsx` hoặc `.csv` hợp lệ trên máy tính.
- **Main Steps:**
  1. Tải lên file Excel/CSV tại `COLL-002`.
  2. Chọn Source Profile cho đợt nhập dữ liệu.
  3. Ánh xạ (map) các cột trong file sang trường cố định / Custom Fields của hệ thống.
  4. Xem trước dữ liệu đã chuẩn hóa và các cảnh báo lỗi dòng (nếu có).
  5. Nhấn *Thực hiện Import*.
  6. Hệ thống nhập các dòng hợp lệ, chạy `Duplicate Detection` (tự động gộp bản ghi độ tin cậy rất cao, đẩy bản ghi nghi ngờ vào `COLL-004`).
  7. Hiển thị báo cáo tổng kết (thành công, gộp tự động, chờ duyệt trùng, lỗi) và ghi lịch sử chạy vào `COLL-001` & `SRC-002`.
- **Alternative Paths:**
  - 4a. Người dùng tải xuống danh sách dòng lỗi để chỉnh sửa file gốc rồi import lại sau.
- **Error States:** File sai định dạng, vượt dung lượng cho phép hoặc không có dòng dữ liệu hợp lệ nào → Dừng import và báo lỗi cụ thể.
- **Success Criteria:** Các bản ghi hợp lệ được đưa vào kho BĐS, lịch sử thu thập được lưu đầy đủ.

---

### `UF-03` — Thu thập BĐS bằng Website Crawler
- **Flow ID:** `UF-03`
- **Flow Name:** Thu thập BĐS bằng Website Crawler
- **User Goal:** Tự động lấy thông tin BĐS từ một URL cụ thể hoặc quét theo bộ lọc từ website công khai khả thi.
- **Trigger:** Người dùng mở `COLL-003` từ `COLL-001` hoặc Quick Actions.
- **Preconditions:** Máy tính có kết nối internet; website nguồn nằm trong danh sách khả thi.
- **Main Steps:**
  1. Chọn chế độ: *Nhập URL thủ công* hoặc *Quét theo bộ lọc*.
  2. Nhập URL hoặc chọn Source Profile + điều kiện bộ lọc, sau đó nhấn *Bắt đầu thu thập*.
  3. Hệ thống tải và bóc tách dữ liệu thô, chạy bước chuẩn hóa dữ liệu (`UF-04`).
  4. Hệ thống chạy kiểm tra trùng lặp (`UF-05`).
  5. Lưu BĐS mới (hoặc đưa vào `COLL-004` nếu nghi ngờ trùng) và ghi nhận kết quả vào lịch sử chạy (`COLL-001`, `SRC-002`).
- **Alternative Paths:**
  - 3a. Chế độ URL thủ công cho phép người dùng xem trước dữ liệu vừa bóc tách trên `PROP-003` và chỉnh sửa nhanh trước khi lưu.
- **Error States:** URL sai định dạng (`EC-05`), website chặn/lỗi cấu trúc (`EC-04`), mất mạng → Ghi log lỗi, thông báo rõ lý do và gợi ý nhập thủ công.
- **Success Criteria:** Dữ liệu khả thi được thu thập thành công, lỗi crawler không ảnh hưởng hoạt động cục bộ.

---

### `UF-04` — Chuẩn hóa dữ liệu BĐS
- **Flow ID:** `UF-04`
- **Flow Name:** Chuẩn hóa dữ liệu BĐS
- **User Goal:** Đảm bảo dữ liệu BĐS từ nhiều nguồn khác nhau thống nhất về đơn vị (VND, m²), định dạng địa chỉ và cấu trúc trường dữ liệu.
- **Trigger:** Tự động kích hoạt khi lưu BĐS thủ công (`UF-01`), Import Excel/CSV (`UF-02`), hoặc chạy Crawler (`UF-03`).
- **Preconditions:** Có dữ liệu thô đầu vào.
- **Main Steps:**
  1. Hệ thống làm sạch khoảng trắng, chuẩn hóa định dạng tiền tệ về VND, diện tích về m², chuẩn hóa cấu trúc địa chỉ.
  2. Ánh xạ các thuộc tính không thuộc trường cố định sang `Custom Fields` hoặc `Notes`.
  3. Đánh dấu các trường thiếu hoặc không thể tự chuẩn hóa để người dùng kiểm tra.
- **Alternative Paths:**
  - 3a. Người dùng chỉnh sửa trực tiếp các giá trị chưa chuẩn trên màn hình xem trước hoặc `PROP-002`.
- **Error States:** Giá trị không thể chuyển đổi kiểu dữ liệu (ví dụ chữ không rõ nghĩa trong trường số) → Gắn cờ lỗi định dạng (`EC-02`).
- **Success Criteria:** Dữ liệu lưu vào kho sạch, đồng nhất và tìm kiếm/so sánh được chính xác.

---

### `UF-05` — Phát hiện và xử lý BĐS trùng lặp
- **Flow ID:** `UF-05`
- **Flow Name:** Phát hiện và xử lý BĐS trùng lặp (Duplicate Detection)
- **User Goal:** Tránh tồn tại nhiều hồ sơ trùng nhau cho cùng một BĐS nhưng không làm mất dữ liệu do gộp nhầm.
- **Trigger:** Hệ thống phát hiện bản ghi nghi ngờ trùng khi nhập/thu thập, tạo cảnh báo tại `DASH-001` / `NOTI-001` và tăng badge tại `COLL-004`.
- **Preconditions:** Có ít nhất 1 cặp BĐS nghi ngờ trùng trong hàng đợi `COLL-004`.
- **Main Steps:**
  1. Người dùng mở Hàng đợi duyệt trùng lặp (`COLL-004`).
  2. Chọn một cặp nghi ngờ trùng để mở màn hình so sánh (`COLL-005`).
  3. Đối chiếu các trường thông tin giữa hồ sơ hiện có và hồ sơ mới thu thập.
  4. Chọn *Gộp hồ sơ* (chọn giữ giá trị nào ở các trường khác biệt) hoặc *Giữ riêng biệt*.
  5. Hệ thống cập nhật dữ liệu, giữ liên kết với các Source Profile liên quan và ghi vào lịch sử thay đổi (`PROP-002`).
- **Alternative Paths:**
  - Trường hợp độ tin cậy trùng lặp rất cao: hệ thống tự động gộp theo `BR-COLL-04` và ghi nhận vào lịch sử thay đổi.
- **Error States:** Hồ sơ gốc đã bị lưu trữ/xóa trước khi người dùng kịp duyệt → Thông báo cập nhật lại danh sách hàng đợi.
- **Success Criteria:** Bản ghi nghi ngờ trùng được xử lý dứt điểm, không mất vết nguồn hàng.

---

### `UF-06` — Xác minh BĐS
- **Flow ID:** `UF-06`
- **Flow Name:** Xác minh hồ sơ BĐS (Tổng thể & Theo nhóm thông tin)
- **User Goal:** Đánh dấu rõ mức độ tin cậy của từng nhóm thông tin (giá, pháp lý, hiện trạng, nguồn) và trạng thái xác minh tổng thể của BĐS.
- **Trigger:** Người dùng mở tab *Xác minh* trong Chi tiết BĐS (`PROP-002`).
- **Preconditions:** Hồ sơ BĐS đã tồn tại.
- **Main Steps:**
  1. Xem danh sách các nhóm thông tin cần xác minh trên `PROP-002`.
  2. Cập nhật trạng thái xác minh cho từng nhóm kèm ghi chú kiểm chứng (nếu có).
  3. Cập nhật trạng thái xác minh tổng thể của hồ sơ.
  4. Nhấn *Lưu*. Hệ thống ghi nhận thời điểm và nội dung xác minh vào Lịch sử thay đổi.
- **Alternative Paths:**
  - 2a. Xác minh từng phần (chỉ xác minh giá và nguồn, để pháp lý ở trạng thái chờ xác minh).
- **Error States:** Mất kết nối/lỗi lưu cục bộ → Thông báo lỗi và giữ nguyên dữ liệu đang nhập trên form.
- **Success Criteria:** Trạng thái xác minh mới hiển thị rõ trên `PROP-002` và có thể lọc được trên `PROP-001`.

---

### `UF-07` — Quản lý nguồn dữ liệu (Source Management)
- **Flow ID:** `UF-07`
- **Flow Name:** Quản lý Source Profile & Đánh giá độ tin cậy
- **User Goal:** Lưu trữ thông tin nguồn hàng, theo dõi lịch sử thu thập và đánh giá độ tin cậy để ưu tiên nguồn chất lượng.
- **Trigger:** Người dùng mở `SRC-001` từ Sidebar.
- **Preconditions:** Người dùng đã đăng nhập.
- **Main Steps:**
  1. Nhấn `+ Thêm nguồn` để mở `SRC-003` (hoặc chọn một nguồn hiện có để mở `SRC-002`).
  2. Nhập/cập nhật tên nguồn, phân loại (cá nhân, môi giới, website, file), mức độ tin cậy và ghi chú.
  3. Trên `SRC-002`, theo dõi danh sách BĐS thuộc nguồn và lịch sử các lần thu thập (thành công/lỗi).
- **Alternative Paths:**
  - 3a. Đánh dấu nguồn ngưng hoạt động nếu nguồn không còn sử dụng (vẫn giữ dữ liệu lịch sử).
- **Error States:** Trùng tên nguồn hoặc thiếu tên nguồn bắt buộc → Báo lỗi ngay trên biểu mẫu.
- **Success Criteria:** Source Profile được lưu trữ đầy đủ và liên kết chính xác với các BĐS & lịch sử thu thập.

---

## Nhóm 2: Tìm kiếm, Shortlist & So sánh BĐS

### `UF-08` — Tìm kiếm và lọc BĐS (Nâng cao & Ngôn ngữ tự nhiên)
- **Flow ID:** `UF-08`
- **Flow Name:** Tìm kiếm và lọc BĐS
- **User Goal:** Tìm nhanh các BĐS đáp ứng tiêu chí cụ thể bằng bộ lọc đa tiêu chí hoặc câu tiếng Việt tự nhiên.
- **Trigger:** Người dùng mở `PROP-001` từ Sidebar hoặc dùng Global Search.
- **Preconditions:** Kho dữ liệu có BĐS.
- **Main Steps:**
  1. Nhập câu tìm kiếm ngôn ngữ tự nhiên (ví dụ: *"nhà phố quận 7 dưới 8 tỷ"*) và/hoặc chọn các bộ lọc (khu vực, giá VND, diện tích, trạng thái, xác minh, nguồn, Custom Fields).
  2. Hệ thống phân tích tiêu chí, hiển thị các thẻ bộ lọc đang áp dụng và trả về danh sách BĐS phù hợp.
  3. Sắp xếp kết quả (giá, diện tích, ngày cập nhật) và nhấn mở `PROP-002` để xem chi tiết.
- **Alternative Paths:**
  - 2a. Không có kết quả → Hiển thị gợi ý xóa bớt điều kiện lọc (`EC-09`).
- **Error States:** Khoảng giá/diện tích nhập không hợp lệ (giá tối thiểu > giá tối đa) → Báo lỗi tại ô lọc.
- **Success Criteria:** Người dùng tìm thấy đúng danh sách BĐS mong muốn trong thời gian ngắn.

---

### `UF-09` — Tạo Shortlist và So sánh BĐS
- **Flow ID:** `UF-09`
- **Flow Name:** Tạo Shortlist & So sánh BĐS
- **User Goal:** Gom các BĐS tiềm năng vào danh sách chọn lọc và so sánh song song các thông số chính.
- **Trigger:** Người dùng nhấn biểu tượng yêu thích / *Thêm vào Shortlist* trên `PROP-001`, `PROP-002`, hoặc `CRM-002` (tab Matching).
- **Preconditions:** Có ít nhất 1 BĐS trong kho.
- **Main Steps:**
  1. Mở `SHRT-003`, chọn danh sách Shortlist có sẵn hoặc tạo danh sách mới (có thể gắn với một khách hàng).
  2. Truy cập `SHRT-001` để xem các BĐS trong Shortlist.
  3. Chọn từ 2 BĐS trở lên và nhấn *So sánh*.
  4. Xem bảng so sánh song song trên `SHRT-002` (giá, diện tích, khu vực, xác minh, ghi chú).
- **Alternative Paths:**
  - 4a. Từ màn hình so sánh, chọn BĐS tốt nhất và nhấn *Giới thiệu cho khách hàng* (`REC-001`).
- **Error States:** Chọn ít hơn 2 BĐS khi nhấn So sánh → Hiển thị thông báo yêu cầu chọn tối thiểu 2 BĐS.
- **Success Criteria:** Danh sách Shortlist được lưu và bảng so sánh hiển thị rõ ràng, chính xác.

---

## Nhóm 3: Customer CRM, Matching, Recommendation & Interaction

### `UF-10` — Tiếp nhận khách hàng
- **Flow ID:** `UF-10`
- **Flow Name:** Tiếp nhận và tạo hồ sơ khách hàng
- **User Goal:** Lưu thông tin khách hàng mới từ nhiều nguồn (nhập tay, Excel/CSV, ghi nhận nguồn nền tảng) vào CRM.
- **Trigger:** Người dùng nhấn `+ Thêm khách hàng` (`CRM-003`) hoặc `Import Excel/CSV` (`CRM-004`) từ `CRM-001` / Quick Actions.
- **Preconditions:** Người dùng đã đăng nhập.
- **Main Steps:**
  1. Nhập thông tin liên hệ (tên, số điện thoại, kênh liên hệ), nguồn khách hàng và trạng thái Pipeline ban đầu (`New`).
  2. (Tùy chọn) Nhập ngay nhu cầu sơ bộ.
  3. Nhấn *Lưu*. Hệ thống kiểm tra trùng số điện thoại và tạo hồ sơ khách hàng mới (`CRM-002`).
- **Alternative Paths:**
  - 3a. Trùng số điện thoại với khách hàng đã có → Cảnh báo và cho phép mở thẳng hồ sơ cũ để cập nhật thay vì tạo trùng.
- **Error States:** Thiếu tên khách hàng hoặc sai định dạng số điện thoại/email → Báo lỗi trên form.
- **Success Criteria:** Hồ sơ khách hàng được tạo, hiển thị trên `CRM-001`.

---

### `UF-11` — Quản lý nhu cầu khách hàng
- **Flow ID:** `UF-11`
- **Flow Name:** Cập nhật và quản lý nhu cầu khách hàng
- **User Goal:** Ghi nhận chi tiết tiêu chí tìm BĐS của khách để làm cơ sở cho Property Matching.
- **Trigger:** Người dùng mở tab *Hồ sơ & Nhu cầu* trên `CRM-002`.
- **Preconditions:** Hồ sơ khách hàng đã tồn tại.
- **Main Steps:**
  1. Nhấn *Chỉnh sửa nhu cầu* trên `CRM-002`.
  2. Nhập/cập nhật: khu vực mong muốn, khoảng ngân sách (VND), diện tích, loại hình BĐS và yêu cầu đặc biệt.
  3. Nhấn *Lưu*.
  4. Hệ thống cập nhật nhu cầu và tự động làm mới kết quả `Property Matching`.
- **Alternative Paths:**
  - Khách hàng thay đổi nhu cầu (`EC-08`) → Cập nhật tiêu chí mới, giữ nguyên lịch sử giới thiệu trước đó.
- **Error States:** Khoảng ngân sách/diện tích không hợp lệ (min > max) → Báo lỗi và không lưu.
- **Success Criteria:** Nhu cầu được lưu có cấu trúc và kết quả Matching phản ánh ngay tiêu chí mới.

---

### `UF-12` — Matching khách hàng với BĐS
- **Flow ID:** `UF-12`
- **Flow Name:** Tự động ghép nối BĐS phù hợp với khách hàng (Property Matching)
- **User Goal:** Nhanh chóng xác định các BĐS trong kho khớp nhất với nhu cầu hiện tại của khách hàng.
- **Trigger:** Người dùng mở tab *BĐS phù hợp (Property Matching)* trên `CRM-002`.
- **Preconditions:** Khách hàng đã có thông tin nhu cầu; kho có BĐS khả dụng.
- **Main Steps:**
  1. Hệ thống tự động đối chiếu nhu cầu khách hàng với các BĐS đang khả dụng.
  2. Hiển thị danh sách BĐS gợi ý theo thứ tự mức độ phù hợp, nêu rõ tiêu chí khớp/chưa khớp.
  3. Người dùng xem nhanh chi tiết (`PROP-002`), thêm vào Shortlist (`SHRT-003`) hoặc chọn *Giới thiệu cho khách* (`REC-001`).
- **Alternative Paths:**
  - 2a. Không có BĐS khớp hoàn toàn (`EC-09`) → Hiển thị nhóm gần khớp hoặc lối tắt mở `PROP-001` để tìm thủ công.
- **Error States:** Khách hàng chưa có tiêu chí nhu cầu nào → Hiển thị lời nhắc nhập nhu cầu trước khi chạy Matching.
- **Success Criteria:** Người dùng chọn được danh sách BĐS phù hợp để giới thiệu mà không cần rà soát thủ công toàn kho.

---

### `UF-13` — Giới thiệu BĐS cho khách hàng
- **Flow ID:** `UF-13`
- **Flow Name:** Ghi nhận giới thiệu BĐS (Property Recommendation)
- **User Goal:** Lưu lại chính xác những BĐS nào đã được giới thiệu cho khách hàng nào để tránh giới thiệu trùng và theo dõi tiến độ xem nhà.
- **Trigger:** Người dùng nhấn *Giới thiệu BĐS* từ `CRM-002` (tab Matching / Recommendations), `PROP-002`, hoặc `SHRT-002`.
- **Preconditions:** Có hồ sơ khách hàng và hồ sơ BĐS.
- **Main Steps:**
  1. Mở modal `REC-001` (đã điền sẵn khách hàng hoặc BĐS tùy ngữ cảnh).
  2. Chọn BĐS / Khách hàng tương ứng, ngày giới thiệu và ghi chú ban đầu.
  3. Nhấn *Xác nhận giới thiệu*.
  4. Hệ thống tạo liên kết N–N giữa Khách hàng và BĐS, hiển thị đồng thời trên tab *BĐS đã giới thiệu* của `CRM-002` và tab *Khách hàng liên quan* của `PROP-002`.
- **Alternative Paths:**
  - 3a. BĐS đã từng giới thiệu cho khách này trước đó → Hiển thị cảnh báo trùng lặp để người dùng xác nhận có muốn ghi nhận lại không.
- **Error States:** Chưa chọn BĐS hoặc chưa chọn khách hàng → Không cho phép lưu.
- **Success Criteria:** Lịch sử giới thiệu được ghi nhận đầy đủ ở cả hai chiều (Khách hàng ↔ BĐS).

---

### `UF-14` — Ghi nhận phản hồi và lịch sử tương tác
- **Flow ID:** `UF-14`
- **Flow Name:** Ghi nhận phản hồi BĐS & Lịch sử tương tác khách hàng
- **User Goal:** Lưu lại toàn bộ diễn biến tư vấn, lịch sử xem nhà, phản hồi của khách và đặt nhắc việc cho bước tiếp theo.
- **Trigger:** Người dùng nhấn *Ghi nhận tương tác* (`INT-001`) hoặc cập nhật phản hồi trên một mục giới thiệu tại `CRM-002`.
- **Preconditions:** Hồ sơ khách hàng đã tồn tại.
- **Main Steps:**
  1. **Cập nhật phản hồi BĐS:** Trên tab *BĐS đã giới thiệu* (`CRM-002`), cập nhật trạng thái (đã xem nhà, quan tâm, từ chối) và lý do/phản hồi chi tiết của khách.
  2. **Ghi nhận tương tác:** Mở `INT-001`, chọn kênh liên hệ (gọi điện, nhắn tin, gặp mặt), thời gian, nội dung trao đổi.
  3. (Tùy chọn) Đặt thời hạn nhắc việc chăm sóc tiếp theo → Tự động đồng bộ sang `NOTI-001` và Action Center (`DASH-001`).
  4. Cập nhật trạng thái Customer Pipeline nếu tiến trình thay đổi và nhấn *Lưu*.
- **Alternative Paths:**
  - 1a. Khách từ chối và thay đổi yêu cầu → Chuyển nhanh sang `UF-11` để cập nhật nhu cầu mới.
- **Error States:** Nội dung tương tác để trống hoặc ngày nhắc việc nằm trong quá khứ → Cảnh báo và yêu cầu chỉnh sửa.
- **Success Criteria:** Dòng thời gian tương tác và lịch sử phản hồi BĐS được cập nhật đầy đủ, nhắc việc hoạt động đúng hạn.

---

## Sơ đồ liên kết Luồng người dùng (User Flow Overview)

```mermaid
flowchart LR
    UF01["UF-01 Thủ công"] --> UF04["UF-04 Chuẩn hóa"]
    UF02["UF-02 Excel/CSV"] --> UF04
    UF03["UF-03 Crawler"] --> UF04
    UF07["UF-07 Nguồn hàng"] --> UF02
    UF07 --> UF03
    UF04 --> UF05["UF-05 Duyệt trùng"]
    UF05 --> UF06["UF-06 Xác minh"]
    UF06 --> UF08["UF-08 Tìm kiếm & Lọc"]
    UF08 --> UF09["UF-09 Shortlist & So sánh"]

    UF10["UF-10 Tiếp nhận khách"] --> UF11["UF-11 Nhu cầu khách"]
    UF11 --> UF12["UF-12 Matching"]
    UF08 --> UF12
    UF12 --> UF13["UF-13 Giới thiệu BĐS"]
    UF09 --> UF13
    UF13 --> UF14["UF-14 Phản hồi & Tương tác"]
```

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Xây dựng đầy đủ 14 User Flows cốt lõi kèm sơ đồ liên kết Mermaid. |
