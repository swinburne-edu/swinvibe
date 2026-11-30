# Phương án xây dựng CMS cho SWIN VIBES

> Ngày lập: 30/11/2026 · Trạng thái: **Đề xuất – chờ duyệt**
> Liên quan: [PHUONG_AN_SWINVIBES.md](PHUONG_AN_SWINVIBES.md) (phân tích PDF, thiết kế, so sánh stack)
> Stack giả định: **Directus 11 (CMS) + MySQL 8.4 + Nuxt 3 (site người đọc)** — khuyến nghị ở mục 3.2. Mô hình dữ liệu, quy trình và màn hình bên dưới dùng được cho stack khác (Wagtail, Payload, Strapi) nếu đổi.

---

## 1. Mục tiêu CMS

1. Biên tập viên **tự ra một số báo mới** (Issue) từ đầu đến khi xuất bản, không cần lập trình viên.
2. Nhập bài theo đúng "khuôn" tạp chí (kicker, tiêu đề, sapo, ảnh, 2 phần nội dung, hộp trích dẫn…) để site luôn đúng nhận diện.
3. Có quy trình **viết → duyệt → hẹn giờ → xuất bản**, lưu lịch sử phiên bản và khôi phục được.
4. Quản lý ảnh, PDF, bản lật trang tập trung; tự tối ưu ảnh.
5. Người đọc **xem tự do**; CMS chỉ dành cho nhân sự nội bộ.

**Ngoài phạm vi giai đoạn 1:** bình luận, tài khoản người đọc, bán/thu phí, newsletter email (để giai đoạn sau).

---

## 2. Vai trò & phân quyền

| Vai trò | Số báo (Issue) | Bài viết | Media | Cấu hình / người dùng |
|---|---|---|---|---|
| **Quản trị (Admin)** | Toàn quyền | Toàn quyền | Toàn quyền | Toàn quyền |
| **Tổng biên tập** | Tạo, sửa, sắp trang, xuất bản, gỡ | Duyệt, xuất bản, gỡ, sửa mọi bài | Toàn quyền | Xem |
| **Biên tập viên** | Xem, sửa số ở trạng thái nháp | Tạo, sửa mọi bài **chưa xuất bản**, gửi duyệt | Upload, sửa thông tin | — |
| **Cộng tác viên / phóng viên** | Xem | Tạo, sửa **bài của mình** khi còn nháp, gửi duyệt | Upload ảnh cho bài của mình | — |
| **Thiết kế / Media** | Upload bìa, PDF, xuất ảnh trang | Sửa ảnh/caption | Toàn quyền | — |
| **Site Reader (token server Nuxt)** | Chỉ đọc số `published` và `published_at <= now` | Chỉ đọc bài `published`, đã tới giờ, thuộc số đã xuất bản (ẩn `review_note`) | Đọc file | — |
| **Public (trình duyệt)** | — | — | Chỉ đọc file (`/assets`) để hiện ảnh | — |

> Cập nhật Sprint 2: nội dung **không** mở cho Public. Site Nuxt đọc qua token tĩnh của user "Site Reader (API)" ở phía server, nên khối nội dung của bài nháp không thể bị dò bằng id từ trình duyệt.

Thực hiện bằng **Directus Roles + Permissions có filter** (ví dụ `user_created = $CURRENT_USER AND status IN (draft, changes_requested)`), kiểm tra ở server, không chỉ ẩn nút trên giao diện.
Bắt buộc **2FA** cho Admin và Tổng biên tập.

---

## 3. Quy trình biên tập (workflow)

### 3.1 Bài viết

```
draft ──gửi duyệt──> in_review ──duyệt──> approved ──hẹn giờ/xuất bản──> published ──> archived
  ▲                     │
  └──yêu cầu sửa────────┘ (changes_requested + ghi chú)
```

- Chỉ Tổng biên tập/Admin chuyển sang `approved` / `published`.
- Bài `published` khi sửa sẽ tạo **bản nháp chỉnh sửa** (Directus Content Versioning). Bản đang chạy giữ nguyên cho tới khi "Promote" bản mới.
- Mỗi lần đổi trạng thái: ghi người thực hiện, thời gian, ghi chú; gửi thông báo trong CMS (và email nếu bật).

### 3.2 Số báo (Issue)

```
planning ──> in_production ──> ready ──> published ──> archived
```

- `planning`: lên mục lục, tạo các "ô trang" trống (ví dụ 16 trang, gán chuyên mục).
- `in_production`: gắn bài vào ô trang, upload bìa/PDF.
- `ready`: kiểm tra tự động (mục 6.4) phải đạt hết.
- `published`: xuất bản số **và tất cả bài approved trong số** cùng lúc (hoặc hẹn giờ).

---

## 4. Mô hình dữ liệu (MySQL 8.4)

> Tất cả bảng có thêm `id`, `date_created`, `user_created`, `date_updated`, `user_updated` (Directus tự quản lý). Dùng `utf8mb4_unicode_ci`.

### 4.1 Nội dung chính

**issues** (số báo)

| Trường | Kiểu | Ghi chú |
|---|---|---|
| number | SMALLINT UNIQUE | 1, 2, 3… |
| slug | VARCHAR(120) UNIQUE | `01-november-2026` (tự sinh) |
| title | VARCHAR(200) | "The people. The moments. The possibilities." |
| tagline | VARCHAR(255) | Dòng dưới bìa |
| month_label | VARCHAR(40) | "NOVEMBER 2026" |
| cover_image | FK → directus_files | Bắt buộc khi `ready` |
| cover_topics | JSON | ["Graduation","Community",…] |
| editor_note | TEXT | Lời ban biên tập (hoặc dùng bài Editorial) |
| pdf_file | FK → directus_files | Bản PDF tải về |
| flipbook_pages | JSON | Danh sách file ảnh từng trang (do Flow sinh ra) |
| page_count | TINYINT | |
| theme | JSON | Màu nhấn riêng của số (tuỳ chọn) |
| status | ENUM | planning / in_production / ready / published / archived |
| published_at | DATETIME | Hẹn giờ |
| seo_title, seo_description, og_image | | |

**articles** (bài viết = 1 "trang" tạp chí)

| Trường | Kiểu | Ghi chú |
|---|---|---|
| issue_id | FK → issues | Có thể NULL (bài web lẻ, không thuộc số) |
| position | TINYINT | Thứ tự trang trong số; UNIQUE (issue_id, position) |
| slug | VARCHAR(160) | UNIQUE (issue_id, slug) |
| section_label | VARCHAR(40) | Footer: "GRADUATION" |
| kicker | VARCHAR(80) | "THE COVER STORY" |
| title | VARCHAR(200) | Bắt buộc |
| deck | VARCHAR(300) | Sapo |
| layout | ENUM | cover / editorial / hero_photo / two_photo / poster / contact |
| bg_tone | ENUM | cream / blue / beige / mint / lavender |
| hero_image | FK → files | |
| hero_caption | VARCHAR(160) | |
| content | JSON (M2A blocks) | Xem 4.2 |
| excerpt | VARCHAR(300) | Dùng cho thẻ bài, RSS |
| reading_minutes | TINYINT | Tự tính |
| authors | M2M → contributors | |
| categories | M2M → categories | |
| tags | M2M → tags | |
| status | ENUM | draft / in_review / changes_requested / approved / published / archived |
| review_note | TEXT | Ghi chú khi yêu cầu sửa |
| published_at | DATETIME | |
| locale | CHAR(2) | vi / en (chuẩn bị song ngữ) |
| translation_of | FK → articles | Liên kết bản dịch |
| seo_title, seo_description, og_image, canonical_url | | |

### 4.2 Khối nội dung (block) của bài — Directus Many-to-Any

Bám sát các thành phần trong PDF:

| Block | Trường | Ví dụ trong PDF |
|---|---|---|
| `block_section` | subhead, body (rich text giới hạn: đậm, nghiêng, link, list) | "THE MOMENT ARRIVES" + đoạn văn |
| `block_two_columns` | left (section), right (section) | Hai cột ở mọi trang |
| `block_image` | file, caption, credit, size (full/half) | Ảnh tốt nghiệp |
| `block_gallery` | files[], layout (2-up / 3-up / strip) | Trang 04, 09 |
| `block_callout` | label, text, style (box/quote/toolkit) | "YOUR FIRST-WEEK TOOLKIT", "THE BIG IDEA" |
| `block_pull_quote` | text | "A degree is a milestone…" |
| `block_list` | title, items[] | 3 điểm đến Global Gateway |
| `block_event` | name, date, location | Các mốc cuộc thi |
| `block_embed` | url (YouTube/Facebook) | Video sự kiện |
| `block_contact` | (lấy từ settings) | Trang 16 |

→ Biên tập viên chỉ chọn và sắp các khối, **không gõ HTML**. Site Nuxt có 1 component cho mỗi khối.

### 4.3 Danh mục & phụ trợ

```
categories      name, slug, description, color           (Graduation, Student life, Industry, Careers…)
tags            name, slug
contributors    name, role ("Student reporter"), avatar, bio, user_id (liên kết tài khoản CMS, tuỳ chọn)
pages           title, slug, content (blocks), status    (Giới thiệu, Ban biên tập, Liên hệ)
navigation      location (header/footer), items JSON
settings (singleton)  site_name, logo, hotline, campuses JSON [{city, address}], socials JSON,
                      default_og_image, analytics_id
redirects       from_path, to_path, code (301/302)
```

### 4.4 Hệ thống (Directus có sẵn)

`directus_files` (ảnh/PDF, focal point, alt), `directus_revisions` + `directus_activity` (lịch sử & audit), `directus_versions` (bản nháp của bài đã xuất bản), `directus_users/roles/permissions`, `directus_notifications`.

### 4.5 Chỉ mục

- `articles (status, published_at)`, `articles (issue_id, position)`, `issues (status, published_at)`.
- FULLTEXT `articles (title, deck, excerpt)` cho tìm kiếm; nội dung block được ghép vào cột `search_text` (Flow cập nhật khi lưu).

---

## 5. Màn hình CMS

| Màn hình | Chức năng |
|---|---|
| **Dashboard** | Số đang làm và tiến độ (x/16 trang đã duyệt), bài chờ duyệt, bài hẹn giờ, hoạt động gần đây |
| **Issues – danh sách** | Lưới bìa các số, lọc theo trạng thái/năm |
| **Issue Builder** (extension tuỳ biến) | Bảng 16 ô trang dạng thumbnail; kéo thả đổi thứ tự; mỗi ô hiện trạng thái bài (màu); nút "Thêm trang", "Gắn bài có sẵn"; upload bìa + PDF; nút **Kiểm tra trước xuất bản** |
| **Article Editor** | Form theo khuôn (kicker/title/deck/layout/tông nền) + trình soạn block + **Live Preview** bên phải (iframe Nuxt chế độ xem trước); đếm ký tự cho title/deck; cảnh báo ảnh thiếu alt |
| **Duyệt bài** | Danh sách `in_review`; nút Duyệt / Yêu cầu sửa (bắt buộc ghi chú); so sánh với phiên bản trước |
| **Thư viện Media** | Thư mục theo số (`/issues/01/`), chọn focal point, bắt buộc alt, tự sinh WebP nhiều cỡ |
| **Flipbook Manager** | Upload PDF → bấm "Xuất ảnh trang" → xem trước 16 trang → gắn vào số |
| **Nhập từ PDF** (công cụ) | Upload PDF → trích chữ theo trang → tạo sẵn bài nháp (kicker/title/deck/sections đoán theo cỡ chữ) → biên tập viên rà lại |
| **Danh mục, Tags, Cộng tác viên, Trang tĩnh, Menu, Cài đặt, Redirects** | CRUD chuẩn |
| **Người dùng & vai trò** | Chỉ Admin |

---

## 6. Tự động hoá (Directus Flows / Extensions)

| # | Kích hoạt | Hành động |
|---|---|---|
| 6.1 | Lưu bài | Sinh slug nếu trống; tính `reading_minutes`, `excerpt`, `search_text` |
| 6.2 | Cron mỗi phút | Bài/số `approved` có `published_at <= now` → `published` |
| 6.3 | Xuất bản / gỡ / sửa nội dung đã xuất bản | Gọi webhook Nuxt `POST /api/revalidate` (có secret) để xoá cache trang liên quan; cập nhật sitemap |
| 6.4 | Chuyển số sang `ready` | Kiểm tra: có bìa, PDF, đủ page_count, mọi ô trang có bài `approved`, mọi ảnh có alt, slug không trùng, không có link hỏng → thiếu thì chặn và liệt kê lỗi |
| 6.5 | Upload PDF vào số | Job xuất ảnh WebP từng trang (pdftoppm/sharp, 1x + 2x) → lưu `flipbook_pages`, `page_count` |
| 6.6 | Gửi duyệt / yêu cầu sửa / duyệt | Thông báo trong CMS + email cho người liên quan |
| 6.7 | Nhập từ PDF | Endpoint extension: trích chữ + ảnh → tạo bài `draft` |

---

## 7. Hợp đồng API cho site người đọc (Nuxt)

Token **chỉ đọc** cho vai trò Public; mọi truy vấn đều lọc `status = published`.

| Mục đích | Request Directus |
|---|---|
| Số mới nhất | `GET /items/issues?filter[status][_eq]=published&sort=-published_at&limit=1&fields=*,cover_image.*` |
| Kho số | `GET /items/issues?filter[status][_eq]=published&sort=-number&fields=number,slug,title,month_label,cover_image` |
| Mục lục 1 số | `GET /items/issues?filter[slug][_eq]=:slug&fields=*,articles.slug,articles.title,articles.kicker,articles.position,articles.hero_image&deep[articles][_sort]=position` |
| Chi tiết bài | `GET /items/articles?filter[slug][_eq]=:a&filter[issue_id][slug][_eq]=:i&fields=*,content.*.*,authors.*,categories.*` |
| Theo chủ đề | `GET /items/articles?filter[categories][categories_id][slug][_eq]=:c&sort=-published_at&page=:p` |
| Tìm kiếm | `GET /items/articles?search=:q&filter[status][_eq]=published` |
| Ảnh | `GET /assets/:id?width=1200&format=webp&quality=80` |
| Xem trước (CMS) | Nuxt `/preview?token=…&type=article&id=…` dùng token biên tập riêng, `noindex` |

Nuxt gọi qua `@directus/sdk`, có kiểu TypeScript sinh từ schema (`directus-typeforge` hoặc tự định nghĩa).

---

## 8. Bảo mật & vận hành

- CMS ở subdomain riêng (`cms.…`), có thể giới hạn IP/VPN nội bộ; site đọc ở domain công khai.
- 2FA cho vai trò quản lý; mật khẩu mạnh; khoá tài khoản khi đăng nhập sai nhiều lần.
- Giới hạn upload: ảnh ≤ 10 MB (jpg/png/webp), PDF ≤ 50 MB; kiểm tra MIME thật.
- Rich text dùng danh sách thẻ cho phép (whitelist) → chống XSS khi render.
- Không lưu dữ liệu cá nhân người đọc (không còn bước "nhập mã").
- Sao lưu: `mysqldump` hằng ngày + đồng bộ thư mục uploads (giữ 30 ngày); thử khôi phục mỗi tháng.
- Snapshot schema Directus (`directus schema snapshot`) lưu trong Git → dựng lại môi trường giống hệt.
- Log có trace; theo dõi uptime.

### Triển khai (Docker Compose)

```
nginx      → swinvibes.<domain> (Nuxt) , cms.<domain> (Directus)
nuxt       → Node 22, SSR, cache SWR
directus   → Directus 11, extensions/, uploads volume (hoặc S3/MinIO)
mysql      → MySQL 8.4, volume dữ liệu
worker     → (tuỳ chọn) xử lý PDF → ảnh
```

Môi trường dev chạy được trên máy hiện tại: MySQL của Laragon + `npx directus start` + `npm run dev` (Nuxt).

---

## 9. Lộ trình triển khai CMS

| Sprint | Nội dung | Tiêu chí hoàn thành |
|---|---|---|
| **S1 – Nền tảng** (1 ngày) | Cài Directus + MySQL, tạo collections mục 4, quan hệ, enum, chỉ mục; snapshot schema vào Git | Tạo được Issue + Article có block qua Studio |
| **S2 – Phân quyền & workflow** (1 ngày) | 5 vai trò, permission có filter, trạng thái bài/số, Flow 6.1, 6.2, 6.6 | Test: cộng tác viên không sửa được bài người khác hoặc bài đã xuất bản; Public không đọc được nháp |
| **S3 – Media & flipbook** (1 ngày) | Thư mục file, alt bắt buộc, preset ảnh, Flow 6.5 xuất ảnh trang | Upload PDF 16 trang → có 16 ảnh WebP |
| **S4 – Trải nghiệm biên tập** (1,5 ngày) | Extension Issue Builder (kéo thả trang), Live Preview với Nuxt, kiểm tra trước xuất bản 6.4 | Biên tập viên dựng xong 1 số mẫu không cần hướng dẫn |
| **S5 – Nhập Issue 01** (0,5 ngày) | Công cụ/seed nhập từ PDF hiện có (chữ đã trích + ảnh) | Issue 01 đủ 16 trang ở trạng thái approved |
| **S6 – Kết nối site & cache** (0,5 ngày) | Token Public, webhook revalidate 6.3, sitemap | Sửa bài → site cập nhật < 1 phút |
| **S7 – Bảo mật & bàn giao** (0,5 ngày) | 2FA, giới hạn upload, backup, tài liệu hướng dẫn biên tập viên (ảnh chụp từng bước) | Checklist bảo mật đạt; khôi phục backup thành công |

**Tổng ≈ 6 ngày** cho CMS (song song có thể làm site Nuxt người đọc ≈ 3–4 ngày).

---

## 10. Kiểm thử

| Nhóm | Kiểm tra |
|---|---|
| Phân quyền | Mỗi vai trò × mỗi thao tác (đọc/tạo/sửa/xoá/xuất bản) đúng bảng mục 2; Public gọi API lấy nháp → 403/rỗng; IDOR: đổi id bài người khác |
| Workflow | Chuyển trạng thái sai thứ tự bị chặn; hẹn giờ xuất bản đúng giờ; sửa bài đã xuất bản không ảnh hưởng bản đang chạy cho tới khi promote |
| Dữ liệu | Slug trùng trong cùng số bị chặn; position trùng bị chặn; xoá số có bài → chặn hoặc yêu cầu xác nhận |
| Media | File sai định dạng/quá cỡ bị từ chối; ảnh thiếu alt chặn `ready`; PDF lỗi → báo lỗi rõ, không treo |
| Tích hợp | Xuất bản → webhook revalidate được gọi đúng 1 lần; webhook sai secret → 401 |
| E2E (Playwright) | Cộng tác viên viết bài → gửi duyệt → Tổng biên tập duyệt → hẹn giờ → bài hiện trên site |

---

## 11. Quyết định cần chốt

1. **Directus (cấu hình + extension)** hay **tự viết CMS** từ đầu? Khuyến nghị Directus: tiết kiệm ~70% công, vẫn tuỳ biến được bằng extension. Tự viết chỉ hợp khi cần quy trình rất đặc thù.
   - Lưu ý giấy phép: Directus dùng BSL 1.1, **miễn phí cho tổ chức doanh thu/tài trợ < 5 triệu USD/năm**; nếu vượt cần mua license → cần xác nhận với nhà trường. Nếu vướng license: Strapi (MIT) hoặc Payload (MIT) là thay thế.
2. Danh sách vai trò thực tế và ai là Tổng biên tập.
3. Có cần song ngữ Việt–Anh ngay từ số 1 không.
4. CMS chỉ truy cập trong mạng nội bộ hay mở Internet (kèm 2FA).
5. Chu kỳ ra số (hằng tháng?) và số trang cố định (16) hay linh hoạt.
6. Lưu file local trên VPS hay S3/MinIO.
