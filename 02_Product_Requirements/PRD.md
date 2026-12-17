# PRODUCT REQUIREMENTS DOCUMENT (PRD)
## Real Estate CRM & Property Source Management

> **Phiên bản:** v2.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Finalized Draft (Đã cập nhật toàn bộ `OQ-01`–`OQ-10` và `OQ-MATCH-01/02`; chờ Project Owner ký duyệt cuối)  
> **Tài liệu tham chiếu:** [PROJECT_OVERVIEW.md](file:///e:/RealEstateManagement/00_Project_Context/PROJECT_OVERVIEW.md), [DISCOVERY_DECISIONS.md](file:///e:/RealEstateManagement/01_Product_Discovery/DISCOVERY_DECISIONS.md), [MVP_SCOPE.md](file:///e:/RealEstateManagement/02_Product_Requirements/MVP_SCOPE.md), [BUSINESS_RULES.md](file:///e:/RealEstateManagement/02_Product_Requirements/BUSINESS_RULES.md), [OPEN_QUESTIONS.md](file:///e:/RealEstateManagement/01_Product_Discovery/OPEN_QUESTIONS.md)

---

## A. PRODUCT OVERVIEW

### 1. Product Vision `[Confirmed]`
Xây dựng một nền tảng quản lý bất động sản nội bộ toàn diện (**Internal Real Estate Management Platform**) chạy ưu tiên trên máy tính cá nhân (**Local-first**), miễn phí/mã nguồn mở (**Free-first**), giúp một người quản lý bất động sản kiểm soát tập trung toàn bộ vòng đời từ thu thập nguồn hàng, chuẩn hóa dữ liệu, kết nối khách hàng, đến vận hành marketing và quản lý giao dịch trong dài hạn.

### 2. Product Positioning `[Confirmed]`
- **Loại sản phẩm:** Internal Web Application (Single-user, Desktop-first, Vietnamese-first).
- **Hai nghiệp vụ kinh doanh trọng tâm (tầm nhìn tổng thể):**
  1. **Property Source Management** (Quản lý nguồn hàng bất động sản).
  2. **Marketing Operations** (Vận hành marketing bất động sản — triển khai ở giai đoạn mở rộng).
- **Nghiệp vụ kết nối:** **Customer CRM** đóng vai trò hỗ trợ và kết nối nguồn hàng với nhu cầu khách hàng.

### 3. Product Objectives `[Confirmed]`
1. Tập trung hóa và chuẩn hóa dữ liệu nguồn hàng BĐS từ nhiều kênh thu thập khác nhau (thủ công, Excel/CSV, Website Crawler).
2. Giảm thiểu dữ liệu trùng lặp và sai lệch thông qua cơ chế Duplicate Detection, xác minh theo nhóm thông tin và cảnh báo thay đổi định kỳ.
3. Tăng tốc độ tìm kiếm BĐS (bao gồm tìm kiếm nâng cao và ngôn ngữ tự nhiên) và tự động ghép nối (Matching) với nhu cầu khách hàng.
4. Lưu trữ đầy đủ lịch sử tư vấn, giới thiệu BĐS, phản hồi và tương tác khách hàng để không bỏ sót cơ hội.
5. Đảm bảo an toàn dữ liệu tuyệt đối trên máy cá nhân thông qua xác thực và cơ chế sao lưu/khôi phục tin cậy.

### 4. Business Context `[Confirmed]`
Người quản lý bất động sản cá nhân thường phải xử lý lượng lớn thông tin nguồn hàng phân tán (từ file Excel, tin đăng website, môi giới, chủ nhà) song song với danh sách khách hàng có nhu cầu đa dạng. Việc quản lý rời rạc dẫn đến thất lạc dữ liệu, trùng lặp tin đăng, khó kiểm chứng độ tin cậy của nguồn và mất nhiều thời gian rà soát thủ công khi cần tìm BĐS phù hợp cho khách.

### 5. Target User `[Confirmed]`
- **Người dùng duy nhất (Single-user):** Cá nhân quản lý/kinh doanh bất động sản tại Việt Nam.
- **Đặc điểm sử dụng:** Làm việc chủ yếu trên máy tính cá nhân (Desktop-first), sử dụng tiếng Việt mặc định, làm việc với đơn vị tiền tệ VND và định dạng dữ liệu Việt Nam.

### 6. User Pain Points `[Confirmed / Proposed]`
- `[Confirmed]` Dữ liệu nguồn hàng phân tán ở nhiều nơi (Excel, website, ghi chú cá nhân), khó tổng hợp và dễ bị trùng lặp.
- `[Confirmed]` Khó theo dõi độ tin cậy của từng nguồn hàng và không biết thông tin nào đã được xác minh, thông tin nào chưa.
- `[Confirmed]` Mất thời gian rà soát thủ công để ghép nối nhu cầu của nhiều khách hàng với danh sách BĐS sẵn có.
- `[Confirmed]` Dễ quên lịch sử đã giới thiệu BĐS nào cho khách nào, phản hồi ra sao và các công việc cần xử lý theo thời hạn.
- `[Proposed]` Rủi ro mất dữ liệu kinh doanh quan trọng khi lưu trữ rời rạc trên máy cá nhân mà không có cơ chế sao lưu định kỳ.

---

## B. PRODUCT SCOPE

### 1. In Scope (Tổng thể sản phẩm) `[Confirmed]`
- Property Management, Data Collection, Source Management, Property Search.
- Customer CRM, Property Matching, Property Recommendation, Interaction History, Shortlist.
- Dashboard & Notification (Action Center, Notification Center, nhắc việc theo thời hạn).
- Backup & Recovery, Authentication & Data Protection.
- *(Giai đoạn mở rộng)* Marketing Operations, Transaction Management, Document Management tập trung.

### 2. Out of Scope `[Confirmed]`
- Hệ thống đa người dùng (Multi-user) và phân quyền phức tạp (Complex RBAC).
- Tự động đăng bài trực tiếp lên mạng xã hội/sàn BĐS (Marketing chỉ dừng ở hỗ trợ tạo, lưu và sao chép để người dùng tự đăng).
- Tự động kết luận trạng thái thực tế của BĐS từ crawler mà không có xác nhận của người dùng.
- Cam kết crawl mọi website bất kể rào cản kỹ thuật hay chính sách nền tảng.
- Các dịch vụ trả phí bắt buộc cho tính năng cốt lõi (đi ngược nguyên tắc Free-first).

- **MVP Scope (Phương án B — MVP thực dụng) `[Confirmed]`:**
  1. **Property Management & Media:** Hồ sơ BĐS (`SALE`/`RENT`, 12 loại hình mở rộng qua cấu hình, trường cố định + Notes + Custom Fields), 2 chiều trạng thái độc lập (6 Availability + 4 Verification & 6 nhóm xác minh), lịch sử thay đổi, ảnh BĐS & upload PDF/tài liệu cơ bản (lưu file cục bộ + metadata SQLite).
  2. **Data Collection & Crawler:** Nhập thủ công, Excel/CSV, Website Crawler local-first nâng cao (đa website qua adapter, queue, concurrency/resource limits, pause/resume/cancel, quét định kỳ cảnh báo — tuân thủ ToS), Duplicate Detection (High/Medium/Low + Undo Merge, không ghi đè dữ liệu đã xác minh).
  3. **Source Management:** Source Profile, độ tin cậy, cấu hình trạng thái từng website crawler, lịch sử thu thập.
  4. **Property Search:** Tìm kiếm nâng cao, bộ lọc đa tiêu chí (`SALE`/`RENT`), Natural Language Search bằng **Local Vietnamese rule-based parser** theo luồng 4 bước (nhập → chuyển bộ lọc → xác nhận → tìm).
  5. **Customer CRM:** Hồ sơ khách hàng, nhu cầu, nguồn khách thủ công (dropdown/tag) & Excel/CSV, **Customer Pipeline 7 bước**, **ViewingAppointment cơ bản**, **Task & Reminder cơ bản**.
  6. **Property Matching:** Lọc theo điều kiện (**NO SCORING**) theo `CustomerRequirement` + Over-Budget Tolerance (`<= 10%` và `> 10%–20%` = Near Match; `> 20%` loại mặc định).
  7. **Property Recommendation:** Quản lý BĐS đã giới thiệu (N–N), lịch sử xem nhà & phản hồi.
  8. **Interaction History:** Lịch sử liên hệ & tương tác.
  9. **Shortlist:** Yêu thích, danh sách BĐS & so sánh.
  10. **Dashboard** *(mức hỗ trợ vận hành cần thiết — Property & CRM)*.
  11. **Notification** *(mức cơ bản — cảnh báo hệ thống & nhắc việc/task theo thời hạn)*.
  12. **Backup & Security:** Backup tự động hàng ngày, Backup thủ công ngay, chọn thư mục cục bộ, retention & tự động dọn bản cũ, Restore kiểm tra toàn vẹn; 1 tài khoản username/password cục bộ.

### 4. Future Scope (Giai đoạn mở rộng) `[Confirmed]`
- **Marketing Operations:** AI tạo nội dung (1 hoặc nhiều BĐS), tự động lưu, quản lý trạng thái bài viết (`Draft`/`Ready`/`Published`/`Archived`), Property Media & Media Library, Template tùy chỉnh, AI Content QA, ghi nhận URL & tương tác thủ công, Marketing Analytics.
- **Transaction Management:** Quản lý giao dịch mua/bán/thuê (thương lượng, đặt cọc, hợp đồng, thanh toán, bàn giao), chi phí/doanh thu/lợi nhuận, quản lý hoa hồng (cố định/% và trạng thái dự kiến/đã thanh toán/còn lại).
- **Document Management tập trung:** Phân loại, tìm kiếm, xem trước, ghi chú, quản lý phiên bản, tham chiếu chéo nhiều hồ sơ *(chờ xác nhận mức tối thiểu trong MVP tại OQ-02)*.
- **Tích hợp nâng cao:** Google Maps, Google Drive, AI API nâng cao, kết nối Facebook/Zalo (nếu khả thi về API & chính sách).

---

## C. BUSINESS REQUIREMENTS

| STT | Nghiệp vụ | Mô tả yêu cầu nghiệp vụ | Phạm vi | Trạng thái |
|---|---|---|---|---|
| 1 | **Property Source Management** | Thu thập dữ liệu nguồn hàng từ nhiều kênh (nhập thủ công, Excel/CSV, Website Crawler), phát hiện trùng lặp và giám sát biến động định kỳ mà không tự động kết luận trạng thái thực tế. | MVP | `[Confirmed]` |
| 2 | **Property Management** | Lưu trữ hồ sơ BĐS chuẩn hóa (trường cố định, Notes, Custom Fields), quản lý trạng thái, xác minh tổng thể & theo từng nhóm thông tin, và ghi nhận lịch sử thay đổi quan trọng. | MVP | `[Confirmed]` |
| 3 | **Source Management** | Quản lý hồ sơ các nguồn cung cấp BĐS (Source Profile), theo dõi độ tin cậy và lịch sử thu thập dữ liệu của từng nguồn. | MVP | `[Confirmed]` |
| 4 | **Customer CRM** | Quản lý thông tin khách hàng, nhu cầu mua/thuê, nguồn khách, theo dõi tiến trình chăm sóc (Customer Pipeline), lịch hẹn và task *(chi tiết ranh giới MVP chờ xác nhận OQ-01)*. | MVP | `[Confirmed]` |
| 5 | **Property Matching** | Tự động đối chiếu tiêu chí nhu cầu của khách hàng với kho BĐS để đề xuất danh sách BĐS phù hợp nhất. | MVP | `[Confirmed]` |
| 6 | **Property Recommendation** | Quản lý danh sách BĐS đã giới thiệu cho từng khách hàng (quan hệ N–N), ghi nhận lịch sử xem nhà và phản hồi của khách. | MVP | `[Confirmed]` |
| 7 | **Interaction History** | Ghi nhận đầy đủ lịch sử liên hệ, cuộc gọi, tin nhắn, gặp mặt và ghi chú tương tác với khách hàng theo dòng thời gian. | MVP | `[Confirmed]` |
| 8 | **Shortlist** | Cho phép đánh dấu BĐS yêu thích, gom nhóm vào danh sách chọn lọc và so sánh các BĐS cạnh nhau theo các tiêu chí chính. | MVP | `[Confirmed]` |
| 9 | **Dashboard** | Cung cấp góc nhìn tổng quan về nguồn hàng, khách hàng và ưu tiên Action Center (các đầu việc cần xử lý ngay). Trong MVP chỉ phục vụ vận hành cơ bản (chưa gồm Marketing). | MVP *(Cơ bản)* / Future *(Đầy đủ)* | `[Confirmed]` |
| 10 | **Notification** | Cung cấp Notification Center tập trung hiển thị cảnh báo từ crawler, cảnh báo trùng lặp cần duyệt và nhắc việc theo thời hạn. | MVP *(Cơ bản)* | `[Confirmed]` |
| 11 | **Marketing Operations** | Hỗ trợ tạo nội dung marketing bằng AI (có QA và Template), quản lý vòng đời bài viết, kho media, ghi nhận hiệu quả đăng bài thủ công và phân tích so sánh. | Future | `[Confirmed]` |
| 12 | **Transaction Management** | Quản lý toàn bộ quy trình giao dịch mua/bán/thuê từ thương lượng đến bàn giao, hạch toán chi phí/doanh thu/lợi nhuận và theo dõi công nợ hoa hồng. | Future | `[Confirmed]` |
| 13 | **Document Management** | Lưu trữ và quản lý tài liệu tập trung (phân loại, tìm kiếm, xem trước, ghi chú, phiên bản) với khả năng tham chiếu từ nhiều hồ sơ khác nhau. | Future *(Chờ xác nhận mức tối thiểu cho MVP tại OQ-02)* | `[Confirmed]` |

---

## D. FUNCTIONAL REQUIREMENTS

### Nhóm 1: Property Management & Verification (MVP)

#### `FR-PROP-01` — Quản lý hồ sơ BĐS (CRUD + Custom Fields)
- **Description:** Cho phép người dùng tạo, xem, cập nhật và lưu trữ hồ sơ BĐS với đầy đủ trường cố định, ghi chú và trường tùy chỉnh.
- **Actor:** Quản lý BĐS (Single-user).
- **Preconditions:** Người dùng đã đăng nhập vào hệ thống.
- **Main Flow:**
  1. Người dùng mở chức năng tạo mới hoặc chỉnh sửa hồ sơ BĐS.
  2. Người dùng nhập/cập nhật các trường cố định, Notes và Custom Fields (nếu có).
  3. Người dùng lưu hồ sơ.
  4. Hệ thống kiểm tra hợp lệ dữ liệu, kiểm tra trùng lặp (`FR-COLL-04`) và lưu vào cơ sở dữ liệu.
- **Alternative Flow:**
  - 4a. Dữ liệu thiếu trường bắt buộc hoặc sai định dạng → Hệ thống hiển thị thông báo lỗi tại trường tương ứng và không lưu.
  - 4b. Phát hiện nghi ngờ trùng lặp → Hệ thống cảnh báo và cho phép người dùng chọn gộp hoặc tiếp tục tạo mới.
- **Business Rules:** `BR-PROP-01`, `BR-PROP-03`, `BR-PROP-05`, `BR-COLL-03`.
- **Expected Result:** Hồ sơ BĐS được lưu trữ chính xác, hiển thị đầy đủ thông tin và ghi nhận vào lịch sử thay đổi nếu là cập nhật quan trọng.
- **Priority:** Must Have.
- **Scope:** MVP `[Confirmed]`.

#### `FR-PROP-02` — Xác minh hồ sơ BĐS tổng thể và theo nhóm thông tin
- **Description:** Cho phép người dùng đánh dấu trạng thái xác minh cho từng nhóm thông tin (ví dụ: giá, pháp lý, hiện trạng, thông tin nguồn) và trạng thái xác minh tổng thể của BĐS.
- **Actor:** Quản lý BĐS.
- **Preconditions:** Hồ sơ BĐS đã tồn tại trong hệ thống.
- **Main Flow:**
  1. Người dùng mở chi tiết hồ sơ BĐS và chọn mục Xác minh.
  2. Người dùng cập nhật trạng thái xác minh cho từng nhóm thông tin kèm ghi chú (nếu cần).
  3. Người dùng cập nhật trạng thái xác minh tổng thể.
  4. Hệ thống lưu trạng thái và ghi nhận thời điểm xác minh vào lịch sử thay đổi.
- **Alternative Flow:**
  - 3a. Người dùng chỉ xác minh một phần nhóm thông tin → Hệ thống lưu trạng thái từng nhóm và giữ trạng thái tổng thể ở mức chưa xác minh đầy đủ.
- **Business Rules:** `BR-PROP-02`, `BR-PROP-03`, `BR-PROP-06`.
- **Expected Result:** Trạng thái xác minh tổng thể và chi tiết từng nhóm được hiển thị trực quan trên hồ sơ BĐS.
- **Priority:** Must Have.
- **Scope:** MVP `[Confirmed]`.

#### `FR-PROP-03` — Quản lý trạng thái và lịch sử thay đổi quan trọng của BĐS
- **Description:** Cho phép cập nhật trạng thái vòng đời BĐS và xem lại toàn bộ lịch sử các thay đổi quan trọng (giá, trạng thái, xác minh, gộp dữ liệu).
- **Actor:** Quản lý BĐS.
- **Preconditions:** Hồ sơ BĐS đã tồn tại.
- **Main Flow:**
  1. Người dùng thay đổi trạng thái hoặc thông tin quan trọng của BĐS và lưu.
  2. Hệ thống tự động tạo bản ghi lịch sử gồm: trường thay đổi, giá trị cũ, giá trị mới, thời gian.
  3. Người dùng mở tab Lịch sử thay đổi để tra cứu theo trình tự thời gian.
- **Alternative Flow:**
  - 1a. Không có trường quan trọng nào thay đổi → Không tạo bản ghi lịch sử dư thừa.
- **Business Rules:** `BR-PROP-03`, `BR-PROP-04`, `BR-PROP-06`.
- **Expected Result:** Mọi biến động quan trọng của BĐS đều được truy vết minh bạch.
- **Priority:** Must Have.
- **Scope:** MVP `[Confirmed]`.

---

### Nhóm 2: Data Collection & Source Management (MVP)

#### `FR-COLL-01` — Nhập dữ liệu BĐS từ file Excel/CSV
- **Description:** Cho phép người dùng tải lên file Excel/CSV, ánh xạ cột dữ liệu (column mapping) sang các trường của hệ thống và nhập hàng loạt BĐS.
- **Actor:** Quản lý BĐS.
- **Preconditions:** Người dùng có file `.xlsx` hoặc `.csv` trên máy tính.
- **Main Flow:**
  1. Người dùng chọn chức năng Import Excel/CSV và chọn file.
  2. Hệ thống đọc tiêu đề cột và cho phép ánh xạ sang trường cố định / Custom Fields, đồng thời chọn Source Profile.
  3. Hệ thống kiểm tra hợp lệ dữ liệu và chạy Duplicate Detection.
  4. Hệ thống nhập các bản ghi hợp lệ, tự động gộp bản ghi trùng độ tin cậy rất cao và đưa bản ghi nghi ngờ trùng vào hàng đợi duyệt.
  5. Hệ thống hiển thị báo cáo kết quả import (thành công, gộp tự động, chờ duyệt, lỗi).
- **Alternative Flow:**
  - 1a. File sai định dạng hoặc hỏng → Thông báo lỗi và dừng quy trình.
  - 3a. Có dòng dữ liệu lỗi định dạng → Bỏ qua dòng lỗi, cho phép tải xuống/xem danh sách lỗi để sửa.
- **Business Rules:** `BR-COLL-01`, `BR-COLL-03`, `BR-COLL-04`, `BR-SRC-02`.
- **Expected Result:** Dữ liệu BĐS từ file được chuẩn hóa, lưu vào hệ thống và ghi nhận lịch sử thu thập cho Source Profile.
- **Priority:** Must Have.
- **Scope:** MVP `[Confirmed]`.

#### `FR-COLL-02` — Thu thập dữ liệu qua Website Crawler (URL thủ công & Bộ lọc khả thi)
- **Description:** Cho phép người dùng nhập một URL tin đăng cụ thể hoặc cấu hình quét tự động theo bộ lọc đối với các website công khai khả thi.
- **Actor:** Quản lý BĐS.
- **Preconditions:** Source Profile của website đã được cấu hình; máy tính có kết nối internet.
- **Main Flow:**
  1. Người dùng chọn chế độ nhập URL thủ công hoặc chạy bộ lọc crawler của một nguồn khả thi.
  2. Hệ thống thu thập dữ liệu thô, bóc tách các trường BĐS.
  3. Hệ thống chạy Duplicate Detection và lưu dữ liệu (hoặc đưa vào hàng đợi duyệt trùng).
  4. Hệ thống ghi nhận lịch sử thu thập vào Source Profile.
- **Alternative Flow:**
  - 2a. Website chặn truy cập, thay đổi cấu trúc HTML hoặc không khả thi để crawl → Hệ thống ghi nhận trạng thái thất bại kèm lý do rõ ràng, không làm treo ứng dụng.
- **Business Rules:** `BR-COLL-01`, `BR-COLL-02`, `BR-COLL-03`, `BR-COLL-04`, `BR-SRC-02`.
- **Expected Result:** Dữ liệu từ các nguồn khả thi được thu thập tự động và ghi nhận lịch sử đầy đủ.
- **Priority:** Should Have (phụ thuộc khả thi nguồn).
- **Scope:** MVP `[Confirmed]`.

#### `FR-COLL-03` — Quét định kỳ phát hiện thay đổi & Tạo cảnh báo
- **Description:** Crawler chạy định kỳ trên các BĐS đã thu thập từ nguồn website để phát hiện thay đổi (ví dụ: đổi giá, mất tin đăng) và tạo cảnh báo cho người dùng.
- **Actor:** Hệ thống (tự động theo lịch) / Quản lý BĐS (xem & xử lý cảnh báo).
- **Preconditions:** BĐS có liên kết URL nguồn và nguồn hỗ trợ quét định kỳ.
- **Main Flow:**
  1. Đến lịch quét, hệ thống kiểm tra lại URL nguồn của các BĐS mục tiêu.
  2. Nếu phát hiện sai khác so với dữ liệu hiện tại (hoặc URL không còn truy cập được), hệ thống tạo thông báo cảnh báo tại Notification Center / Action Center.
  3. Người dùng xem cảnh báo, tự kiểm chứng thực tế và quyết định cập nhật hồ sơ BĐS hay bỏ qua.
- **Alternative Flow:**
  - 1a. Mất kết nối mạng tại thời điểm quét → Ghi log và thử lại ở chu kỳ tiếp theo.
- **Business Rules:** `BR-PROP-04`, `BR-SRC-02`.
- **Expected Result:** Người dùng nhận cảnh báo kịp thời về biến động nguồn hàng mà không bị hệ thống tự ý thay đổi trạng thái thực tế của BĐS.
- **Priority:** Should Have.
- **Scope:** MVP `[Confirmed]`.

#### `FR-COLL-04` — Phát hiện trùng lặp (Duplicate Detection) & Xử lý gộp
- **Description:** Tự động kiểm tra BĐS trùng lặp khi thu thập; tự động gộp khi độ tin cậy rất cao và đưa vào danh sách chờ xác nhận khi chưa chắc chắn.
- **Actor:** Hệ thống / Quản lý BĐS.
- **Preconditions:** Có BĐS mới được nhập/thu thập vào hệ thống.
- **Main Flow:**
  1. Hệ thống so khớp BĐS mới với kho BĐS hiện có.
  2. Nếu độ tin cậy trùng lặp rất cao → Tự động gộp, giữ vết nguồn và ghi lịch sử thay đổi.
  3. Nếu độ tin cậy ở mức nghi ngờ → Đưa vào danh sách chờ xác nhận và tạo thông báo.
  4. Người dùng xem so sánh 2 hồ sơ nghi ngờ trùng và chọn: *Gộp hồ sơ* hoặc *Giữ riêng biệt*.
- **Alternative Flow:**
  - 1a. Không có bản ghi trùng → Lưu mới bình thường.
- **Business Rules:** `BR-COLL-03`, `BR-COLL-04`, `BR-COLL-05`, `BR-COLL-06`.
- **Expected Result:** Kho BĐS sạch, hạn chế tối đa trùng lặp nhưng không gây mất dữ liệu do gộp nhầm.
- **Priority:** Must Have.
- **Scope:** MVP `[Confirmed]`.

#### `FR-SRC-01` — Quản lý Source Profile
- **Description:** Cho phép tạo, sửa, lưu trữ hồ sơ nguồn hàng (cá nhân, môi giới, website, file), đánh giá độ tin cậy và xem lịch sử thu thập của từng nguồn.
- **Actor:** Quản lý BĐS.
- **Preconditions:** Người dùng đã đăng nhập.
- **Main Flow:**
  1. Người dùng tạo mới hoặc mở Source Profile.
  2. Cập nhật thông tin nguồn, phân loại nguồn, mức độ tin cậy và ghi chú.
  3. Xem danh sách BĐS thuộc nguồn và lịch sử các lần thu thập (thời gian, số lượng thành công/lỗi).
- **Alternative Flow:**
  - 1a. Nguồn không còn hoạt động → Đánh dấu ngưng hoạt động (không xóa cứng để giữ lịch sử tham chiếu của BĐS).
- **Business Rules:** `BR-SRC-01`, `BR-SRC-02`, `BR-SRC-03`.
- **Expected Result:** Người dùng đánh giá được chất lượng từng nguồn hàng và kiểm soát hiệu quả thu thập.
- **Priority:** Must Have.
- **Scope:** MVP `[Confirmed]`.

---

### Nhóm 3: Property Search & Shortlist (MVP)

#### `FR-SRCH-01` — Tìm kiếm nâng cao & Bộ lọc đa tiêu chí
- **Description:** Cho phép lọc và tìm kiếm BĐS theo nhiều tiêu chí kết hợp (khu vực, khoảng giá VND, diện tích, loại hình, trạng thái, mức độ xác minh, nguồn, Custom Fields).
- **Actor:** Quản lý BĐS.
- **Preconditions:** Hệ thống có dữ liệu BĐS.
- **Main Flow:**
  1. Người dùng nhập từ khóa và/hoặc chọn các điều kiện lọc.
  2. Hệ thống truy vấn và hiển thị danh sách BĐS phù hợp kèm sắp xếp (theo giá, ngày cập nhật, diện tích...).
- **Alternative Flow:**
  - 2a. Không có kết quả phù hợp → Hiển thị trạng thái trống kèm gợi ý nới lỏng bộ lọc.
- **Business Rules:** `BR-PROP-01`, `BR-PROP-05`.
- **Expected Result:** Trả về danh sách BĐS chính xác, nhanh chóng theo đúng điều kiện lọc.
- **Priority:** Must Have.
- **Scope:** MVP `[Confirmed]`.

#### `FR-SRCH-02` — Tìm kiếm ngôn ngữ tự nhiên (Local Vietnamese Rule-based Parser) `[Confirmed — OQ-06]`
- **Description:** Cho phép người dùng nhập câu truy vấn tiếng Việt tự nhiên (ví dụ: *"nhà phố quận 7 dưới 8 tỷ đã xác minh"*) để bộ phân tích quy tắc cục bộ (không dùng AI API/Local LLM) chuyển thành bộ lọc có cấu trúc.
- **Actor:** Quản lý BĐS.
- **Preconditions:** Hệ thống có dữ liệu BĐS.
- **Main Flow:**
  1. Người dùng nhập câu tìm kiếm tiếng Việt tự nhiên vào thanh tìm kiếm.
  2. Local Vietnamese rule-based parser phân tích các tiêu chí (loại giao dịch, loại hình, vị trí, giá, diện tích, phòng ngủ...) thành bộ lọc có cấu trúc.
  3. Người dùng xem lại và xác nhận (hoặc chỉnh sửa) các bộ lọc đã nhận diện.
  4. Hệ thống thực thi tìm kiếm và trả về danh sách BĐS phù hợp.
- **Alternative Flow:**
  - 2a. Không nhận diện được tiêu chí cấu trúc → Fallback sang tìm kiếm toàn văn (SQLite FTS5) và cho phép chỉnh bộ lọc thủ công.
- **Business Rules:** `BR-PROP-05`, `BR-PROP-07`.
- **Expected Result:** Người dùng tìm nhanh BĐS bằng tiếng Việt tự nhiên hoàn toàn cục bộ, minh bạch và kiểm soát được bộ lọc trước khi chạy.
- **Priority:** Should Have.
- **Scope:** MVP `[Confirmed]`.

#### `FR-SHRT-01` — Quản lý Shortlist & So sánh BĐS
- **Description:** Cho phép đánh dấu yêu thích BĐS, tạo danh sách Shortlist (chung hoặc gắn với khách hàng) và so sánh song song nhiều BĐS.
- **Actor:** Quản lý BĐS.
- **Preconditions:** Có ít nhất 1 BĐS (để lưu shortlist) hoặc từ 2 BĐS trở lên (để so sánh).
- **Main Flow:**
  1. Người dùng đánh dấu yêu thích hoặc thêm BĐS vào một danh sách Shortlist.
  2. Người dùng chọn từ 2 BĐS trở lên trong Shortlist hoặc danh sách tìm kiếm và chọn *So sánh*.
  3. Hệ thống hiển thị bảng so sánh cạnh nhau các thuộc tính chính (giá, diện tích, khu vực, trạng thái xác minh, ghi chú...).
- **Alternative Flow:**
  - 2a. Người dùng chỉ chọn 1 BĐS → Hệ thống thông báo cần chọn tối thiểu 2 BĐS để so sánh.
- **Business Rules:** `BR-CRM-07`.
- **Expected Result:** Người dùng dễ dàng gom nhóm và đối chiếu nhanh các phương án BĐS tốt nhất.
- **Priority:** Must Have.
- **Scope:** MVP `[Confirmed]`.

---

### Nhóm 4: Customer CRM, Matching, Recommendation & Interaction (MVP)

#### `FR-CRM-01` — Quản lý hồ sơ khách hàng & Nhu cầu
- **Description:** Cho phép tạo, sửa, tìm kiếm hồ sơ khách hàng, lưu nguồn khách (thủ công, Excel/CSV, ghi nhận nguồn nền tảng), nhu cầu BĐS chi tiết và trạng thái Customer Pipeline.
- **Actor:** Quản lý BĐS.
- **Preconditions:** Người dùng đã đăng nhập.
- **Main Flow:**
  1. Người dùng tạo mới hồ sơ khách hàng (hoặc import từ Excel/CSV).
  2. Nhập thông tin liên hệ, nguồn khách, trạng thái Pipeline và các tiêu chí nhu cầu (khu vực, ngân sách, diện tích, loại hình, yêu cầu khác).
  3. Lưu hồ sơ khách hàng.
- **Alternative Flow:**
  - 1a. Phát hiện trùng số điện thoại/email khách hàng → Cảnh báo người dùng kiểm tra hồ sơ đã tồn tại.
- **Business Rules:** `BR-CRM-01`, `BR-CRM-02`.
- **Expected Result:** Hồ sơ khách hàng và nhu cầu được lưu trữ có cấu trúc, sẵn sàng cho Property Matching.
- **Priority:** Must Have.
- **Scope:** MVP `[Confirmed]`.

#### `FR-MATCH-01` — Ghép nối BĐS theo điều kiện (Condition-based Property Matching — NO SCORING) `[Confirmed — OQ-MATCH-01/02]`
- **Description:** Tự động lọc kho BĐS khả dụng theo điều kiện của `CustomerRequirement` (tôn trọng `SALE`/`RENT`), phân tách rõ **Normal Match** (trong ngân sách) và **Near Match** (vượt tối đa `<= 10%` và `> 10%–20%`; loại `> 20%`), không chấm điểm % hay trọng số.
- **Actor:** Quản lý BĐS.
- **Preconditions:** Khách hàng đã có thông tin nhu cầu; hệ thống có dữ liệu BĐS.
- **Main Flow:**
  1. Người dùng mở hồ sơ khách hàng và chọn tab *Property Matching*.
  2. Hệ thống lọc BĐS khả dụng theo các điều kiện nhu cầu của khách.
  3. Hệ thống hiển thị danh sách **Normal Match** và **Near Match** kèm giá thực tế, mức chênh lệch ngân sách và giải thích điều kiện khớp minh bạch.
  4. Người dùng có thể thêm trực tiếp BĐS vào Shortlist hoặc giới thiệu cho khách (`FR-REC-01`).
- **Alternative Flow:**
  - 2a. Không có Normal Match → Hiển thị nhóm Near Match (trong biên độ 10–20%) hoặc gợi ý mở tìm kiếm nâng cao `PROP-001`.
- **Business Rules:** `BR-CRM-05`.
- **Expected Result:** Rút ngắn thời gian tìm nguồn hàng phù hợp với giải thích minh bạch, không dùng điểm số mơ hồ.
- **Priority:** Must Have.
- **Scope:** MVP `[Confirmed]`.

#### `FR-REC-01` — Quản lý BĐS đã giới thiệu, Lịch sử xem nhà & Phản hồi
- **Description:** Ghi nhận các BĐS đã giới thiệu cho khách hàng, theo dõi trạng thái giới thiệu, lịch sử xem nhà và phản hồi chi tiết của khách (hỗ trợ quan hệ N–N).
- **Actor:** Quản lý BĐS.
- **Preconditions:** Hồ sơ khách hàng và hồ sơ BĐS đã tồn tại.
- **Main Flow:**
  1. Người dùng chọn 1 hoặc nhiều BĐS để ghi nhận đã giới thiệu cho khách hàng (từ hồ sơ khách, từ Matching hoặc từ hồ sơ BĐS).
  2. Hệ thống tạo bản ghi Recommendation liên kết khách hàng ↔ BĐS kèm ngày giới thiệu.
  3. Khi khách xem nhà hoặc có phản hồi, người dùng cập nhật trạng thái (quan tâm, đã xem nhà, từ chối, lý do...) và ghi chú phản hồi.
- **Alternative Flow:**
  - 1a. BĐS đã từng được giới thiệu cho khách này trước đó → Hệ thống cảnh báo để tránh giới thiệu trùng lặp ngoài ý muốn.
- **Business Rules:** `BR-CRM-03`, `BR-CRM-04`.
- **Expected Result:** Tra cứu được chính xác khách hàng đã xem những BĐS nào và một BĐS đã được giới thiệu cho những khách hàng nào.
- **Priority:** Must Have.
- **Scope:** MVP `[Confirmed]`.

#### `FR-INT-01` — Lưu lịch sử liên hệ và tương tác (Interaction History)
- **Description:** Cho phép ghi nhận và xem lại toàn bộ lịch sử liên hệ (cuộc gọi, tin nhắn, gặp trực tiếp, ghi chú tư vấn) gắn với khách hàng theo dòng thời gian.
- **Actor:** Quản lý BĐS.
- **Preconditions:** Hồ sơ khách hàng đã tồn tại.
- **Main Flow:**
  1. Người dùng mở hồ sơ khách hàng và chọn *Thêm tương tác*.
  2. Chọn kênh liên hệ, thời gian, nội dung trao đổi và (tùy chọn) tạo nhắc việc tiếp theo.
  3. Lưu bản ghi tương tác.
- **Alternative Flow:**
  - 2a. Người dùng không nhập nội dung tóm tắt → Hệ thống yêu cầu nhập tối thiểu nội dung tương tác.
- **Business Rules:** `BR-CRM-06`.
- **Expected Result:** Mọi lịch sử trao đổi với khách hàng được lưu trữ liền mạch, dễ tra cứu trước mỗi lần liên hệ lại.
- **Priority:** Must Have.
- **Scope:** MVP `[Confirmed]`.

---

### Nhóm 5: Dashboard, Notification, Backup & Security (MVP)

#### `FR-DASH-01` — Dashboard vận hành cơ bản & Action Center
- **Description:** Hiển thị tổng quan nhanh tình hình nguồn hàng BĐS, khách hàng và danh sách Action Center (cảnh báo crawler, trùng lặp chờ duyệt, nhắc việc đến hạn).
- **Actor:** Quản lý BĐS.
- **Preconditions:** Người dùng đã đăng nhập.
- **Main Flow:**
  1. Người dùng truy cập màn hình chính (Dashboard).
  2. Hệ thống hiển thị các chỉ số tổng quan (số lượng BĐS theo trạng thái/xác minh, số khách hàng đang chăm sóc) và khối Action Center ưu tiên các việc cần xử lý ngay.
  3. Người dùng nhấn vào từng mục trong Action Center để đi thẳng tới hồ sơ/màn hình xử lý tương ứng.
- **Alternative Flow:**
  - 2a. Chưa có dữ liệu (lần đầu sử dụng) → Hiển thị trạng thái khởi tạo kèm lối tắt nhập BĐS/khách hàng đầu tiên.
- **Business Rules:** `BR-OPS-05`.
- **Expected Result:** Người dùng nắm bắt nhanh việc cần làm ngay khi mở ứng dụng.
- **Priority:** Must Have.
- **Scope:** MVP `[Confirmed]`.

#### `FR-NOTI-01` — Notification Center & Nhắc việc cơ bản theo thời hạn
- **Description:** Hiển thị tập trung các thông báo hệ thống (cảnh báo crawler, bản ghi trùng chờ duyệt) và thông báo nhắc việc theo thời hạn.
- **Actor:** Hệ thống / Quản lý BĐS.
- **Preconditions:** Có sự kiện hệ thống hoặc nhắc việc đến hạn.
- **Main Flow:**
  1. Hệ thống tạo thông báo khi có cảnh báo mới hoặc nhắc việc sắp/đến hạn.
  2. Người dùng mở Notification Center, xem danh sách thông báo chưa đọc/đã đọc và nhấn để mở đối tượng liên quan.
  3. Người dùng đánh dấu đã đọc hoặc hoàn thành nhắc việc.
- **Alternative Flow:**
  - 2a. Không có thông báo mới → Hiển thị trạng thái không có thông báo.
- **Business Rules:** `BR-OPS-05`.
- **Expected Result:** Không bỏ sót cảnh báo biến động nguồn hàng và lịch chăm sóc khách hàng.
- **Priority:** Must Have.
- **Scope:** MVP `[Confirmed]`.

#### `FR-BKP-01` — Sao lưu (Backup) và Khôi phục dữ liệu (Restore)
- **Description:** Cho phép sao lưu dữ liệu hệ thống tự động theo lịch hoặc thủ công theo yêu cầu, và khôi phục lại dữ liệu từ bản sao lưu khi cần.
- **Actor:** Quản lý BĐS / Hệ thống.
- **Preconditions:** Người dùng đã đăng nhập; có quyền ghi vào thư mục lưu trữ cục bộ.
- **Main Flow:**
  1. **Backup thủ công:** Người dùng nhấn *Sao lưu ngay* → Hệ thống đóng gói dữ liệu, lưu vào vị trí đã cấu hình và ghi nhận lịch sử backup.
  2. **Backup tự động:** Hệ thống tự động tạo bản sao lưu theo lịch đã cấu hình.
  3. **Restore:** Người dùng chọn một bản sao lưu, xác nhận thao tác khôi phục → Hệ thống khôi phục dữ liệu về trạng thái của bản sao lưu đó.
- **Alternative Flow:**
  - 3a. File sao lưu bị hỏng hoặc sai định dạng → Hệ thống từ chối khôi phục, giữ nguyên dữ liệu hiện tại và báo lỗi chi tiết.
- **Business Rules:** `BR-OPS-03`, `BR-OPS-04`.
- **Expected Result:** Dữ liệu được bảo vệ an toàn và có thể phục hồi tin cậy khi xảy ra sự cố.
- **Priority:** Must Have.
- **Scope:** MVP `[Confirmed]`.

#### `FR-AUTH-01` — Xác thực tài khoản quản lý đơn lẻ (Single-user Authentication)
- **Description:** Bảo vệ quyền truy cập vào ứng dụng nội bộ bằng cơ chế đăng nhập cho tài khoản quản lý duy nhất.
- **Actor:** Quản lý BĐS.
- **Preconditions:** Tài khoản quản lý đã được thiết lập lần đầu.
- **Main Flow:**
  1. Người dùng mở ứng dụng và nhập thông tin đăng nhập.
  2. Hệ thống xác thực thông tin và mở phiên làm việc.
  3. Người dùng có thể đăng xuất hoặc đổi mật khẩu khi cần.
- **Alternative Flow:**
  - 2a. Sai thông tin đăng nhập → Từ chối truy cập và hiển thị thông báo lỗi.
- **Business Rules:** `BR-OPS-01`, `BR-OPS-02`.
- **Expected Result:** Chỉ người quản lý được xác thực mới có thể truy cập và thao tác dữ liệu.
- **Priority:** Must Have.
- **Scope:** MVP `[Confirmed]`.

---

### Nhóm 6: Future Scope Functional Requirements (Không thuộc MVP)

#### `FR-MKT-01` — Marketing Operations (AI Content, Templates, QA & Analytics)
- **Description:** Hỗ trợ AI tạo nội dung cho 1 hoặc nhiều BĐS theo Template tùy chỉnh, chạy AI Content QA, tự động lưu bài viết, quản lý vòng đời trạng thái (`Draft`/`Ready`/`Published`/`Archived`), quản lý Property Media & Media Library, ghi nhận URL/tương tác thủ công và xem Marketing Analytics.
- **Actor:** Quản lý BĐS.
- **Preconditions:** Hồ sơ BĐS đã tồn tại; cấu hình AI API (nếu sử dụng).
- **Main Flow:** Chọn BĐS & Template → AI tạo bản nháp → Người dùng kiểm tra/QA/chỉnh sửa → Đổi trạng thái `Ready` → Sao chép đăng bên ngoài → Cập nhật `Published`, URL và chỉ số tương tác → Xem báo cáo so sánh hiệu quả.
- **Alternative Flow:** Không có kết nối AI API → Người dùng vẫn soạn thảo thủ công bằng Template và lưu bài viết bình thường.
- **Business Rules:** `BR-FUT-01`, `BR-FUT-02`.
- **Expected Result:** Chuẩn hóa quy trình tạo và đo lường nội dung marketing BĐS.
- **Priority:** Could Have (Giai đoạn mở rộng).
- **Scope:** Future `[Confirmed]`.

#### `FR-TXN-01` — Transaction Management & Commission Tracking
- **Description:** Quản lý giao dịch mua/bán/thuê qua các bước thương lượng, đặt cọc, hợp đồng, thanh toán, bàn giao; quản lý chi phí, doanh thu, lợi nhuận và theo dõi hoa hồng (số tiền cố định hoặc %; trạng thái dự kiến/đã thanh toán/còn lại).
- **Actor:** Quản lý BĐS.
- **Preconditions:** Có hồ sơ BĐS và hồ sơ khách hàng liên quan.
- **Main Flow:** Tạo giao dịch từ BĐS & Khách hàng → Cập nhật từng giai đoạn giao dịch → Nhập giá trị giao dịch, chi phí và cấu hình hoa hồng → Theo dõi tiến độ thanh toán hoa hồng và báo cáo lợi nhuận.
- **Alternative Flow:** Giao dịch bị hủy giữa chừng → Chuyển trạng thái hủy, giữ lại lịch sử chi phí (nếu có) và giải phóng trạng thái BĐS theo xác nhận của người dùng.
- **Business Rules:** `BR-FUT-03`.
- **Expected Result:** Kiểm soát chặt chẽ tiến độ giao dịch và dòng tiền hoa hồng/lợi nhuận.
- **Priority:** Could Have (Giai đoạn mở rộng).
- **Scope:** Future `[Confirmed]`.

#### `FR-DOC-01` — Document Management tập trung
- **Description:** Lưu trữ, phân loại, tìm kiếm, xem trước, ghi chú và quản lý phiên bản tài liệu tập trung; cho phép một tài liệu được tham chiếu từ nhiều hồ sơ khác nhau.
- **Actor:** Quản lý BĐS.
- **Preconditions:** Người dùng đã đăng nhập.
- **Main Flow:** Tải lên tài liệu → Gắn phân loại, ghi chú và liên kết với một hoặc nhiều hồ sơ → Xem trước hoặc tải lên phiên bản mới khi tài liệu thay đổi.
- **Alternative Flow:** Định dạng file không hỗ trợ xem trước trực tiếp → Cung cấp nút tải xuống/mở bằng ứng dụng máy tính.
- **Business Rules:** `BR-FUT-04`.
- **Expected Result:** Tài liệu pháp lý và hồ sơ dự án được quản lý tập trung, tránh lưu trùng lặp.
- **Priority:** Could Have (Giai đoạn mở rộng; *xem OQ-02 cho nhu cầu đính kèm cơ bản ở MVP*).
- **Scope:** Future `[Confirmed]`.

---

## E. NON-FUNCTIONAL REQUIREMENTS

| ID | Nhóm | Yêu cầu phi chức năng | Trạng thái |
|---|---|---|---|
| **NFR-PERF-01** | **Performance** | Hệ thống chạy local-first phải phản hồi nhanh các thao tác tìm kiếm, lọc danh sách BĐS/khách hàng và chuyển trang trên desktop mà không gây giật lag trong quá trình làm việc hằng ngày. | `[Proposed]` |
| **NFR-SEC-01** | **Security** | Bắt buộc xác thực đăng nhập cho tài khoản đơn lẻ; mật khẩu phải được băm (hash) an toàn, không lưu dạng văn bản thuần (plaintext). | `[Confirmed]` |
| **NFR-PRIV-01** | **Privacy** | Dữ liệu BĐS và thông tin cá nhân khách hàng được lưu trữ ưu tiên cục bộ (Local-first), không tự động gửi ra dịch vụ bên ngoài nếu không có hành động/cấu hình chủ động từ người dùng. | `[Confirmed]` |
| **NFR-DATA-01** | **Data Integrity** | Đảm bảo toàn vẹn dữ liệu quan hệ (ví dụ: không mất lịch sử giới thiệu/tương tác khi cập nhật BĐS hoặc nguồn); mọi thao tác gộp trùng hoặc khôi phục phải kiểm soát rủi ro ghi đè. | `[Confirmed]` |
| **NFR-BKP-01** | **Backup & Recovery** | Hỗ trợ sao lưu tự động và thủ công; bản sao lưu phải đầy đủ dữ liệu cần thiết để khôi phục nguyên vẹn trạng thái hệ thống. | `[Confirmed]` |
| **NFR-MAIN-01** | **Maintainability** | Thiết kế theo kiến trúc **Modular** (các module độc lập) để dễ bảo trì và mở rộng Marketing Operations, Transaction Management, Documents ở các giai đoạn sau mà không phá vỡ lõi MVP. | `[Confirmed]` |
| **NFR-USAB-01** | **Usability** | Phong cách **Professional Workspace (Hybrid Minimal + Data-rich)**, tối ưu cho thao tác desktop (bảng dữ liệu rõ ràng, bộ lọc thuận tiện, giảm thao tác thừa). | `[Confirmed]` |
| **NFR-A11Y-01** | **Accessibility** | Đảm bảo độ tương phản chữ dễ đọc, hỗ trợ điều hướng bàn phím cơ bản cho các biểu mẫu nhập liệu và thanh tìm kiếm. | `[Proposed]` |
| **NFR-LOC-01** | **Localization** | Mặc định **tiếng Việt**, định dạng tiền tệ **VND**, ngày tháng (`DD/MM/YYYY`) và dữ liệu theo chuẩn Việt Nam; kiến trúc sẵn sàng hỗ trợ đa ngôn ngữ. | `[Confirmed]` |
| **NFR-REL-01** | **Reliability** | Lỗi từ Website Crawler hoặc kết nối mạng không được làm gián đoạn hay làm sập các chức năng quản lý dữ liệu cục bộ (Property, CRM, Search). | `[Confirmed]` |

---

## F. INTEGRATION REQUIREMENTS

Phân loại rõ 3 nhóm theo yêu cầu trung thực kỹ thuật (không bịa đặt API hay giới hạn miễn phí):

### 1. Tích hợp khả thi (Feasible — Ưu tiên trong MVP) `[Confirmed]`
| ID | Tích hợp | Mục đích | Phạm vi | Ghi chú |
|---|---|---|---|---|
| **INT-01** | **Excel / CSV** | Import/Export danh sách BĐS và khách hàng. | MVP | Hoàn toàn miễn phí, chạy cục bộ bằng thư viện mã nguồn mở. |
| **INT-02** | **Local File Storage** | Lưu trữ dữ liệu ứng dụng và các bản Backup tự động/thủ công trên máy tính cá nhân. | MVP | Phù hợp tuyệt đối với nguyên tắc Local-first & Free-first. |

### 2. Tích hợp cần kiểm chứng (Needs Verification) `[Confirmed]`
| ID | Tích hợp | Mục đích | Phạm vi | Rủi ro / Điều kiện kiểm chứng |
|---|---|---|---|---|
| **INT-03** | **Website Crawler (Website công khai)** | Thu thập BĐS từ URL thủ công, quét theo bộ lọc và kiểm tra thay đổi định kỳ. | MVP | Phụ thuộc cấu trúc HTML, cơ chế chống bot (CAPTCHA/Cloudflare) và điều khoản sử dụng của từng website mục tiêu. Không mặc định mọi nguồn đều crawl được. |
| **INT-04** | **Public APIs & Nguồn dữ liệu riêng** | Nhận dữ liệu BĐS hoặc dữ liệu địa giới hành chính Việt Nam. | MVP / Future | Cần kiểm chứng tính sẵn có, giới hạn tần suất (rate limit) và tính ổn định của từng API cụ thể. |
| **INT-05** | **Facebook / Zalo** | Thu thập nguồn khách hàng hoặc hỗ trợ tương tác. | Future | Phụ thuộc hoàn toàn vào API chính thức, quyền truy cập (permissions) và chính sách nền tảng; không cam kết cứng. |

### 3. Tích hợp có thể phát sinh phí (Potentially Paid — Cân nhắc theo Free-first) `[Confirmed]`
| ID | Tích hợp | Mục đích | Phạm vi | Ghi chú chi phí |
|---|---|---|---|---|
| **INT-06** | **Google Maps** | Hiển thị vị trí BĐS trên bản đồ, định vị địa chỉ. | Future | Có gói miễn phí/hạn mức nhưng có thể yêu cầu thẻ thanh toán hoặc phát sinh phí khi vượt hạn mức; có thể cân nhắc giải pháp bản đồ mã nguồn mở (như OpenStreetMap) ở bước kiến trúc kỹ thuật. |
| **INT-07** | **Google Drive** | Đồng bộ hoặc lưu trữ dự phòng bản Backup / tài liệu lên cloud. | Future | Phụ thuộc dung lượng miễn phí của tài khoản Google cá nhân và cấu hình OAuth. |
| **INT-08** | **AI Services (AI API)** | Hỗ trợ Natural Language Search (nếu chọn AI), AI tạo nội dung Marketing và AI Content QA. | MVP *(tùy chọn OQ-06)* / Future | Các AI API thương mại có thể phát sinh chi phí theo token hoặc giới hạn gói miễn phí; cần đối chiếu nguyên tắc Free-first. |

---

## G. CONSTRAINTS & RISKS

| Nhóm | Ràng buộc / Rủi ro | Tác động & Hướng kiểm soát |
|---|---|---|
| **Single-user** | Chỉ phục vụ 1 tài khoản quản lý. | Đơn giản hóa kiến trúc xác thực, nhưng vẫn phải bảo vệ dữ liệu và tránh thiết kế đóng cứng hoàn toàn nếu cần mở rộng rất xa trong tương lai. |
| **Local-first** | Ứng dụng và dữ liệu chạy trên máy tính cá nhân. | Rủi ro hỏng ổ cứng hoặc mất máy → Bắt buộc có cơ chế Backup tự động/thủ công và khuyến nghị người dùng sao lưu bản backup ra thiết bị/kho lưu trữ khác. |
| **Free-first** | Ưu tiên công cụ miễn phí và mã nguồn mở. | Hạn chế phụ thuộc vào các dịch vụ SaaS/API trả phí; các tính năng AI hoặc Maps phải có phương án dự phòng miễn phí hoặc tắt được. |
| **API Limitations** | Giới hạn rate limit, thay đổi chính sách từ Facebook, Zalo, Google, AI API. | Không xây dựng luồng nghiệp vụ cốt lõi của MVP phụ thuộc cứng vào API bên thứ ba. |
| **Crawler Limitations** | Website nguồn thay đổi giao diện, chặn IP, yêu cầu CAPTCHA. | Thiết kế crawler tách biệt (modular) theo từng nguồn; lỗi crawler chỉ ghi log/cảnh báo và không ảnh hưởng hệ thống chính. |
| **Data Quality** | Dữ liệu từ nhiều nguồn không đồng nhất, thiếu trường, trùng lặp hoặc lỗi thời. | Áp dụng Duplicate Detection (có bước duyệt thủ công), xác minh theo nhóm thông tin và cảnh báo thay đổi định kỳ. |
| **Privacy & Legal** | Thu thập dữ liệu từ website công khai và lưu trữ thông tin cá nhân khách hàng. | Tuân thủ quy định bảo vệ dữ liệu cá nhân, chỉ thu thập dữ liệu công khai hợp lệ, không vượt rào cản bảo mật trái phép. |

---

## H. SUCCESS METRICS `[Proposed]`

Các chỉ số dưới đây được đề xuất để đo lường hiệu quả thực tế của sản phẩm sau khi đưa vào sử dụng *(không tự bịa con số mục tiêu; Project Owner sẽ tự xác lập ngưỡng mục tiêu phù hợp với thực tế kinh doanh)*:

1. **Hiệu quả quản lý nguồn hàng (Property Source Efficiency):**
   - Tỷ lệ hồ sơ BĐS được chuẩn hóa và xác minh đầy đủ trên tổng kho nguồn hàng.
   - Tỷ lệ phát hiện và xử lý trùng lặp thành công (giảm số bản ghi trùng trong kho).
   - Thời gian trung bình để nhập và chuẩn hóa một BĐS mới (so sánh trước và sau khi dùng hệ thống).
2. **Hiệu quả tìm kiếm & ghép nối (Search & Matching Effectiveness):**
   - Thời gian trung bình để tìm danh sách BĐS phù hợp cho một nhu cầu khách hàng.
   - Tỷ lệ BĐS do hệ thống gợi ý (Property Matching) được người dùng chọn để giới thiệu cho khách hàng.
3. **Hiệu quả chăm sóc khách hàng (CRM Adoption):**
   - Tỷ lệ khách hàng có đầy đủ hồ sơ nhu cầu và lịch sử tương tác được cập nhật.
   - Tỷ lệ các nhắc việc và cảnh báo trong Action Center được xử lý đúng hạn.
4. **Độ tin cậy vận hành (Operational Reliability):**
   - Tỷ lệ các bản sao lưu tự động thành công và kiểm thử khôi phục thành công.

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v1.0 | 2026-12-17 | Khởi tạo PRD đầy đủ (Mục A–H) đồng bộ với `DISCOVERY_DECISIONS.md` và `MVP_SCOPE.md`. |
