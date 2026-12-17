# TECH STACK EVALUATION — Đánh giá & Đề xuất Công nghệ

> **Phiên bản:** v2.0  
> **Ngày cập nhật:** 2026-12-17  
> **Trạng thái:** Approved (Tech Stack chính thức đã được Project Owner phê duyệt)

---

## 1. Nguyên tắc đánh giá & Phân biệt chi phí

Mọi công nghệ được đánh giá theo 9 tiêu chí: **License**, **Cost**, **Local Compatibility**, **Learning Curve**, **Performance**, **Maintainability**, **Ecosystem**, **Security**, **Scalability**.

- **Chi phí phần mềm (Software Cost):** Chi phí bản quyền thư viện/framework (ưu tiên 100% miễn phí & mã nguồn mở: MIT, Apache-2.0, BSD, Public Domain).
- **Chi phí vận hành (Operating Cost):** Chi phí hạ tầng khi chạy thực tế — với mô hình **Local-first**, chi phí vận hành chủ yếu là **tài nguyên máy cá nhân (RAM, CPU, ổ cứng)** và **chi phí API bên ngoài** (nếu bật AI API hoặc bản đồ thương mại).

---

## 2. Đánh giá chi tiết từng tầng công nghệ

### 2.1. Frontend
| Lựa chọn | License / Cost | Local & Perf | Ecosystem & Maintainability | Nhận xét cho RealEstate CRM |
|---|---|---|---|---|
| **React + TypeScript (Vite)** | MIT / Miễn phí | Rất tốt (SPA chạy local siêu nhẹ) | Lớn nhất; thư viện bảng dữ liệu (`TanStack Table`) & UI (`Radix`/`shadcn`) cực mạnh | Rất phù hợp cho ứng dụng Data-rich (bảng BĐS, bộ lọc phức tạp, Drawer/Modal). |
| **Vue 3 + TypeScript (Vite)** | MIT / Miễn phí | Rất tốt | Tốt, dễ học, cấu trúc rõ ràng | Lựa chọn thay thế rất tốt nếu nhóm phát triển quen Vue. |
| **Svelte / SvelteKit** | MIT / Miễn phí | Xuất sắc (bundle nhỏ) | Nhỏ hơn React/Vue về thư viện Data Table phức tạp | Hiệu năng cao nhưng ít component enterprise dựng sẵn hơn. |

### 2.2. Backend
| Lựa chọn | License / Cost | Local & Perf | Ecosystem & Maintainability | Nhận xét cho RealEstate CRM |
|---|---|---|---|---|
| **Node.js + Fastify (TypeScript)** | MIT / Miễn phí | Nhanh, nhẹ, đồng nhất 1 ngôn ngữ với Frontend | Mạnh, hỗ trợ schema validation & plugin module rất sạch | Dễ bảo trì cho Single-user Local-first vì dùng chung TypeScript từ Frontend đến Backend & Crawler. |
| **Node.js + Express (TypeScript)** | MIT / Miễn phí | Tốt | Rất phổ biến, tài liệu nhiều | Đơn giản nhưng cần tự cấu trúc nhiều hơn Fastify. |
| **Python + FastAPI** | MIT / Miễn phí | Tốt | Mạnh về xử lý dữ liệu/Excel/AI | Phù hợp nếu sau này chạy nhiều tác vụ AI/NLP cục bộ, nhưng phải duy trì 2 runtime (Node + Python). |

### 2.3. Database
| Lựa chọn | License / Cost | Local & Backup | Performance & Scalability | Nhận xét cho RealEstate CRM |
|---|---|---|---|---|
| **SQLite (chế độ WAL + FTS5)** | Public Domain / Miễn phí | **Xuất sắc:** 1 file duy nhất, không cần cài server CSDL, backup/restore cực kỳ đơn giản | Rất nhanh cho Single-user (xử lý tốt hàng trăm nghìn bản ghi BĐS/khách hàng) | Phù hợp nhất với **Local-first + Single-user + Backup dễ dàng**. |
| **PostgreSQL** | PostgreSQL License / Miễn phí | Cần cài đặt & chạy tiến trình server riêng | Xuất sắc cho đa người dùng & dữ liệu rất lớn | Dư thừa độ phức tạp cài đặt cho Single-user local, nhưng dễ nâng cấp nếu sau này chuyển sang multi-user/cloud. |
| **MySQL** | GPL / Miễn phí | Cần chạy server riêng | Tốt | Ít ưu thế hơn SQLite (về tính local) và PostgreSQL (về tính năng JSON/FTS). |

### 2.4. Data Collection (Import & Crawler)
| Lựa chọn | License / Cost | Ưu điểm | Hạn chế & Lưu ý |
|---|---|---|---|
| **Excel/CSV:** `SheetJS (xlsx)` / `ExcelJS` + `PapaParse` | MIT / Apache-2.0 / Miễn phí | Đọc/ghi `.xlsx` và `.csv` tiếng Việt UTF-8 ổn định hoàn toàn cục bộ. | Không phụ thuộc dịch vụ ngoài. |
| **Static Crawl:** `Cheerio` + `undici/fetch` | MIT / Miễn phí | Rất nhẹ, tốn ít RAM/CPU cho trang HTML tĩnh. | Không chạy được trang render hoàn toàn bằng JavaScript. |
| **Dynamic Crawl:** `Playwright` | Apache-2.0 / Miễn phí | Bóc tách được trang web hiện đại render bằng JS. | Tốn RAM hơn khi chạy; **không** vượt qua được CAPTCHA/anti-bot của website chặn crawl. |

### 2.5. AI (Tùy chọn cho Natural Language Search & Future Marketing)
| Lựa chọn | Chi phí phần mềm | Chi phí vận hành & Giới hạn | Nhận xét |
|---|---|---|---|
| **Rule-based cục bộ (Không AI)** | Miễn phí | 0 đồng, chạy tức thì, 100% riêng tư | **Khuyến nghị cho MVP** Natural Language Search (phân tích quận, giá tỷ/triệu, diện tích, loại hình). |
| **Local AI (Ollama + mô hình nhỏ)** | MIT / Miễn phí | Tốn RAM (8–16GB+) và CPU/GPU máy cá nhân | Phù hợp nếu máy cấu hình đủ mạnh và muốn 100% offline. |
| **Free-tier AI APIs** | Miễn phí có giới hạn | Giới hạn số request/phút, cần mạng, phải gửi câu truy vấn ra ngoài | Cần kiểm tra điều khoản dữ liệu và hạn mức tại thời điểm tích hợp. |
| **Optional Paid AI APIs** | Trả phí theo token | Phát sinh chi phí vận hành hằng tháng | Chỉ cân nhắc ở giai đoạn mở rộng (Marketing Operations) nếu người dùng chủ động bật. |

### 2.6. Mapping (Giai đoạn mở rộng)
| Lựa chọn | License / Cost | Lưu ý |
|---|---|---|
| **OpenStreetMap + Leaflet** | BSD-2 / ODbL / Miễn phí | Miễn phí hoàn toàn; cần tuân thủ chính sách sử dụng tile công khai (không spam request). |
| **Google Maps API** | Thương mại (có hạn mức miễn phí) | Thường yêu cầu gắn thẻ thanh toán và có thể phát sinh phí nếu vượt hạn mức. |

---

## 3. Approved Tech Stack cho MVP `[Confirmed — Approved by Project Owner]`

- **Frontend:** React + TypeScript + Vite + Tailwind CSS + Radix UI / shadcn + TanStack Table.
- **Backend:** Node.js + TypeScript + Fastify (kiến trúc Modular Monolith).
- **Database & ORM:** SQLite (WAL mode + FTS5) + **Drizzle ORM**.
- **Data Import:** **ExcelJS** + **PapaParse**.
- **Crawler:** **Cheerio** + **Playwright** *(chỉ dùng khi trang web yêu cầu dynamic rendering và được phép theo ToS)*.
- **Natural Language Search (MVP):** **Local Vietnamese rule-based parser** (không dùng AI API, không yêu cầu Local LLM; thiết kế tách adapter để mở rộng AI sau này).
- **File & Media Storage (MVP):** Lưu file ảnh/PDF thực tế trong thư mục dữ liệu cục bộ tách biệt; chỉ lưu metadata và đường dẫn tham chiếu trong SQLite (không lưu binary trực tiếp trong SQLite).

---

## Lịch sử thay đổi (Changelog)

| Phiên bản | Ngày | Nội dung thay đổi |
|---|---|---|
| v2.0 | 2026-12-17 | Chốt Approved Tech Stack (bao gồm Drizzle ORM, ExcelJS/PapaParse, Cheerio/Playwright, Local Vietnamese rule-based parser và lưu trữ file cục bộ tách biệt SQLite). |
| v1.0 | 2026-12-17 | Đánh giá khách quan các lựa chọn công nghệ và đề xuất Tech Stack cho MVP. |
