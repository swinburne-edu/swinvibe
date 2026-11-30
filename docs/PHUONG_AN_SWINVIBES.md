# Phương án xây dựng SWIN VIBES (web tạp chí / bản tin nhiều số)

> Ngày lập: 30/11/2026 · Trạng thái: **Đề xuất – chờ duyệt**

## 0. Tình trạng nghiên cứu

| Nguồn | Kết quả |
|---|---|
| `download.swin.edu.vn` | **Không truy cập được** từ máy này: tên miền không có bản ghi A/AAAA trên DNS công khai (Google 8.8.8.8, Cloudflare 1.1.1.1). Có thể là trang nội bộ / chỉ chạy trong mạng FPT–Swinburne, hoặc đã gỡ. Tìm kiếm web cũng không có kết quả. |
| `SWIN_VIBES_16_Pages_English_Original_Photos.pdf` | Đã phân tích đầy đủ: 16 trang A4, nội dung, bố cục, màu, font. |

➡ Cần anh/chị gửi **ảnh chụp màn hình** (trang chủ, trang danh sách, trang đọc, màn hình "nhập mã") hoặc mở quyền truy cập/VPN để đối chiếu cấu trúc download.swin.edu.vn. Phần dưới đây dựa trên PDF + mô tả của anh/chị (trang WordPress có bước "nhập mã / lấy mã" trước khi đọc → bỏ bước này).

## 1. Phân tích phong cách thiết kế từ PDF

### 1.1 Cấu trúc 1 số (Issue 01 – Nov 2026, 16 trang)

| Trang | Chuyên mục (footer) | Kicker | Tiêu đề |
|---|---|---|---|
| 01 | Cover | — | THE PEOPLE. THE MOMENTS. THE POSSIBILITIES. |
| 02 | Editorial | A note from the editors | A season of stories |
| 03 | Graduation | The cover story | A milestone to remember |
| 04 | Achievement | Academic success | Every effort counts |
| 05 | New students | Welcome to campus | The first hello |
| 06 | Support | Study smarter together | The people beside you |
| 07 | Community | Connections that continue | After graduation |
| 08 | Creative learning | Art beyond the classroom | A world we create |
| 09 | Student life | A festival of belonging | Swin La Lune 2026 |
| 10 | Campus culture | Students take the stage | Music, masks & memories |
| 11 | Industry | Theory meets practice | The applied classroom |
| 12 | Business | Understanding digital commerce | Where media meets business |
| 13 | Global pathways | Learning across borders | Global Gateway 2027 |
| 14 | Challenges | Ideas into action | Compete. Create. Grow. |
| 15 | Careers | Preparing for what comes next | The employability edge |
| 16 | Contacts | — | The story continues |

### 1.2 "Khuôn" 1 trang bài (lặp lại ở trang 02–15)

```
┌ thanh navy 4px trên cùng ───────────────────────────────┐
│ SWINVIBES (logo)            SWINBURNE VIETNAM / NOV 2026 │  ← running header + gạch mảnh
│ KICKER (đỏ, in hoa, nhỏ)                                  │
│ Tiêu đề lớn (navy, đậm)                                   │
│ Sapo / deck (xám, 1 dòng)                                 │
│ [Ảnh 1]  [Ảnh 2]   (hoặc 1 ảnh lớn + caption in hoa)      │
│ SUBHEAD A (in hoa)      SUBHEAD B (in hoa)                │
│ Đoạn văn cột trái       Đoạn văn cột phải                 │
│ ┌ Callout / pull-quote / "toolkit" (hộp nền nhạt) ┐       │
│ CAMPUS LIFE • STUDENT STORIES          CHUYÊN MỤC 03/16   │  ← footer
└──────────────────────────────────────────────────────────┘
```

Mỗi bài có cấu trúc dữ liệu rõ ràng → rất hợp để lưu thành **trường có cấu trúc** chứ không phải 1 khối HTML: `kicker, title, deck, images[], sections[2] {subhead, body}, callout {label, text}, section_label`.

### 1.3 Màu (trích trực tiếp từ PDF)

| Token | Mã | Dùng cho |
|---|---|---|
| `--navy` | `#213547` | Logo "SWIN", tiêu đề, thanh trên |
| `--red` | `#C83447` | Logo "VIBES", kicker, gạch nhấn |
| `--ink` | `#203039` | Chữ thân bài |
| `--muted` | `#64737A` | Sapo, header/footer, caption |
| Nền trang luân phiên (pastel) | kem `#FAF7F0`, xanh nhạt `#EAF1F4`, be `#F5EDE0`, xanh bạc hà `#EAF2EC`, tím nhạt `#F1EEF6` | Mỗi bài 1 tông → cảm giác "lật trang" |

### 1.4 Font chữ

- PDF dùng **DejaVu Sans / DejaVu Sans Bold** (font mặc định của công cụ xuất PDF, không phải font thương hiệu).
- Trên web đề xuất (đều có đủ dấu tiếng Việt, miễn phí Google Fonts, có thể tự host):
  - Tiêu đề + logo: **Be Vietnam Pro** 700/800 (gần cảm giác DejaVu Bold nhưng hiện đại hơn).
  - Thân bài: **Be Vietnam Pro** 400 hoặc **Inter** 400, cỡ 17–18px, line-height 1.65.
  - Kicker/header/footer: cùng font, 11–12px, `letter-spacing: .12em`, in hoa.
- Nếu Swinburne có brand guideline font riêng → thay token `--font-display` là xong.

## 2. Mục tiêu sản phẩm

1. Trang tạp chí SWIN VIBES **nhiều số** (Issue 01, 02, …) như bản tin định kỳ.
2. Mỗi số đọc được **2 cách**:
   - **Bản web** (từng bài HTML, responsive, SEO, chia sẻ từng bài).
   - **Bản lật trang (flipbook)** từ file PDF + nút **tải PDF**.
3. **Đọc tự do – không nhập mã, không đăng nhập, không form chặn.**
4. Biên tập viên tự tạo số mới, thêm bài, upload ảnh/PDF qua trang quản trị (không WordPress).

## 3. So sánh phương án kỹ thuật

| | A. Laravel 12 + Filament (đề xuất) | B. Static (Astro) + Markdown | C. Vue SPA + Laravel API |
|---|---|---|---|
| Quản trị cho biên tập viên | ✅ Có sẵn (Filament) | ⚠ Phải sửa file / gắn CMS ngoài | ✅ Phải tự viết |
| SEO / chia sẻ Facebook | ✅ SSR Blade | ✅ | ⚠ Cần SSR/prerender |
| Hợp hạ tầng hiện có (Laragon PHP 8.4, MySQL 8.4) | ✅ | ⚠ Thêm Node build | ✅ |
| Công sức vibe-code | Thấp–vừa | Thấp | Cao |
| Phù hợp chuẩn nội bộ (AGENTS.md: Laravel 12/MySQL 8.4) | ✅ | ✖ khác stack | ✅ |

**Chọn A**: Laravel 12 + Blade (+ Tailwind, Alpine.js) cho site công khai, **Filament v4** cho admin, MySQL 8.4, lưu file trên disk `public` (sau này chuyển S3/MinIO không đổi code).

> Ghi chú: `AGENTS.md` ở `C:\laragon\www` là hợp đồng của dự án Admissions CRM 360 (frontend Vue SPA). SWIN VIBES là site nội dung công khai, cần SEO nên chọn Blade SSR; vẫn giữ Laravel/MySQL đúng stack. Nếu muốn tuân thủ tuyệt đối Vue, dùng Inertia + SSR (tốn công hơn).

### 3.1 Các stack thay thế (không dùng Laravel)

| Phương án | Thành phần | Ưu | Nhược | Hợp khi |
|---|---|---|---|---|
| **D. Astro + Keystatic** ⭐ đề xuất | Astro 5 (sinh trang tĩnh), Keystatic (CMS lưu nội dung thành file Markdown/YAML trong Git), Tailwind, PDF.js + StPageFlip | Nhanh nhất (HTML tĩnh), SEO tốt, **không cần DB/server PHP**, host miễn phí (Cloudflare Pages/Netlify) hoặc Nginx bất kỳ, bảo mật cao (không có backend để tấn công), mỗi số = 1 thư mục → dễ lưu trữ | Mỗi lần xuất bản phải build lại (≈30–60s, tự động qua CI); không hợp nếu cần tương tác động (bình luận, đăng nhập người đọc) | Tạp chí đọc tự do, vài số/tháng — **đúng nhu cầu SWIN VIBES** |
| **E. Next.js + Payload CMS** | Next.js 15 (App Router, SSG/ISR), Payload 3 (CMS chạy chung trong app Next), MongoDB hoặc Postgres/SQLite | Admin rất mạnh, kéo thả block, phân quyền, ISR cập nhật không cần build lại | Cần server Node + DB, vận hành nặng hơn; Payload chưa hỗ trợ MySQL | Muốn mở rộng thành cổng nội dung lớn, nhiều biên tập viên |
| **F. Nuxt 3 + Directus** | Nuxt (Vue 3, SSR/SSG), Directus (headless CMS, **chạy được trên MySQL 8**) | Giữ Vue + MySQL như các dự án khác, admin Directus đẹp, có API REST/GraphQL, quản lý file/ảnh tốt | 2 service (Nuxt + Directus) cần vận hành | Đội đã quen Vue, muốn dùng lại MySQL |
| **G. Hugo + Decap CMS** | Hugo (Go, build cực nhanh), Decap CMS (Git-based) | Siêu nhẹ, build 16 trang < 1s, không phụ thuộc Node runtime | Template Go khó tuỳ biến, Decap UI cũ hơn | Ưu tiên đơn giản, ít thay đổi giao diện |

**Khuyến nghị: D – Astro + Keystatic.**

- Cấu trúc nội dung:
  ```
  src/content/issues/01-november-2026/
    issue.yaml              # number, title, tagline, month, cover, pdf
    articles/03-a-milestone-to-remember.mdoc   # frontmatter: kicker, deck, layout, bg_tone, images…
  public/issues/01/swinvibes-01.pdf, pages/*.webp, images/*
  ```
- Astro Content Collections + Zod schema kiểm tra đủ trường (kicker, title, deck, 2 sections, callout) lúc build → sai là build fail, không lên site lỗi.
- Keystatic chạy ở `/keystatic` khi dev hoặc qua GitHub mode (biên tập viên đăng nhập GitHub, sửa bài, bấm Save → commit → CI build → deploy).
- Flipbook: script build (Node `pdf-to-img` hoặc `pdftoppm` trong CI) xuất ảnh WebP từng trang.
- Tìm kiếm: **Pagefind** (tìm kiếm tĩnh, index lúc build, không cần server).
- Lộ trình rút còn ≈ 3–4 ngày (không phải làm admin/DB).

> Lưu ý: `AGENTS.md` trong `C:\laragon\www` cấm Next.js/Prisma/Postgres cho dự án CRM 360. SWIN VIBES là dự án riêng nên không bị ràng buộc, nhưng nếu muốn đặt chung repo/hạ tầng với CRM thì cần ghi quyết định (ADR) — khi đó F (Nuxt + Directus/MySQL) là phương án ít xung đột nhất.

### 3.2 Stack có database (yêu cầu bắt buộc dùng DB, không Laravel/WordPress)

| # | Stack | Database | Trang quản trị | Ưu | Nhược |
|---|---|---|---|---|---|
| **1** ⭐ | **Nuxt 3 (Vue 3, SSR) + Directus 11** | **MySQL 8.4** (dùng lại Laragon/MySQL hiện có) | Directus Studio có sẵn: nhập bài, upload ảnh/PDF, phân quyền, lịch xuất bản, nhật ký sửa | Giữ Vue + MySQL như các dự án khác; Directus tự sinh REST/GraphQL từ bảng → không phải viết API; xử lý ảnh (resize/WebP) có sẵn | 2 service Node (Nuxt + Directus) |
| 2 | **Next.js 15 + Payload CMS 3** | PostgreSQL (hoặc SQLite) | Payload Admin, block kéo thả rất mạnh | Một app duy nhất (CMS chạy trong Next), TypeScript end-to-end, ISR | Không hỗ trợ MySQL; React |
| 3 | **Nuxt 3 / Next.js + Strapi 5** | MySQL 8 / PostgreSQL | Strapi Admin, Content-Type Builder | Cộng đồng lớn, nhiều plugin, hỗ trợ MySQL | Nâng cấp phiên bản hay vỡ; nặng hơn Directus |
| 4 | **Django 5 + Wagtail 7** | PostgreSQL / MySQL | Wagtail Admin — chuyên cho báo/tạp chí (StreamField, xem trước, duyệt bài, lịch sử phiên bản) | Mô hình "số báo → bài" rất tự nhiên; SSR sẵn, SEO tốt; một service | Python, khác stack hiện tại |
| 5 | **AdonisJS 6 + Inertia/Vue** | MySQL 8 | Tự viết (hoặc AdminJS) | Full-stack Node giống Laravel (ORM Lucid, migration, auth) | Phải tự làm admin → tốn công nhất |

**Khuyến nghị: #1 – Nuxt 3 + Directus + MySQL 8.4.**

```
[Người đọc] ──> Nuxt 3 (SSR + cache, Tailwind, PDF.js + StPageFlip)
                    │  REST /items/issues, /items/articles (token chỉ đọc, public)
                    ▼
               Directus 11 ──> MySQL 8.4 (issues, articles, article_images, categories…)
                    │
                    └─> Storage ảnh/PDF (local → S3/MinIO) + Image transform (WebP)
[Biên tập viên] ──> Directus Studio (/admin)
```

- Dùng nguyên schema mục 4.1 (tạo bảng trong Directus hoặc migration SQL rồi Directus "nhận" bảng có sẵn).
- Quyền Public của Directus: chỉ **đọc** bản ghi `status = published` → đọc tự do, không cần mã.
- Flow Directus: khi upload PDF → webhook gọi job Node (`pdftoppm`) xuất ảnh trang cho flipbook.
- Nuxt dùng `routeRules` (SWR/ISR) cache trang bài; Directus Flow gọi purge khi xuất bản.
- Tìm kiếm: MySQL FULLTEXT qua filter `_search` của Directus.
- Triển khai: Docker Compose (`nuxt`, `directus`, `mysql`, `nginx`) trên VPS Linux.
- Lộ trình ≈ 4–5 ngày (admin có sẵn, chỉ làm giao diện người đọc + flipbook + seed Issue 01).
- Chi tiết CMS (vai trò, workflow, data model, màn hình, Flows, API, lộ trình): xem [PHUONG_AN_CMS.md](PHUONG_AN_CMS.md).

## 4. Kiến trúc & dữ liệu

### 4.1 Bảng dữ liệu (MySQL)

```
issues            id, number (01,02…), slug, title, tagline, month_label ("NOVEMBER 2026"),
                  published_at, status(draft|published), cover_image, pdf_path,
                  pdf_pages, theme_json (màu nhấn tuỳ số), seo_title, seo_description

articles          id, issue_id, position (thứ tự trang), slug, section_label ("GRADUATION"),
                  kicker, title, deck, layout (cover|editorial|two_photo|hero_photo|poster|contact),
                  bg_tone (cream|blue|beige|mint|lavender), body_json (sections[], callout),
                  hero_caption, published_at, status, reading_minutes

article_images    id, article_id, path, alt, caption, credit, position

categories        id, name, slug   (Graduation, Student life, Industry, Careers…)
article_category  (pivot)  → lọc bài theo chủ đề xuyên các số

pages             (Giới thiệu, Liên hệ, Ban biên tập)
settings          (hotline, địa chỉ 4 cơ sở, mạng xã hội)
users             (admin / editor) – chỉ cho trang quản trị
```

### 4.2 Sơ đồ URL (site công khai)

| URL | Nội dung |
|---|---|
| `/` | Số mới nhất nổi bật (cover lớn) + lưới các bài + kệ "Các số trước" |
| `/so` (hoặc `/issues`) | Kho lưu trữ: lưới bìa các số, lọc theo năm |
| `/so/01-november-2026` | Mục lục số: bìa, lời ban biên tập, danh sách 16 bài, nút **Đọc bản lật trang** / **Tải PDF** |
| `/so/01-november-2026/a-milestone-to-remember` | Bài đọc dạng web theo "khuôn" ở 1.2, nút bài trước/sau (như lật trang) |
| `/so/01-november-2026/flipbook` | Trình đọc lật trang PDF (toàn màn hình, phóng to, chuyển trang bằng phím ←/→) |
| `/chu-de/graduation` | Bài theo chủ đề xuyên các số |
| `/tim-kiem?q=` | Tìm kiếm (MySQL FULLTEXT) |
| `/feed.xml`, `/sitemap.xml` | RSS + sitemap |

Không có route nào chặn bằng mã. File PDF phục vụ trực tiếp `/storage/issues/01/swinvibes-01.pdf`.

### 4.3 Trình đọc lật trang (thay plugin WordPress)

- **PDF.js** (Mozilla) render trang PDF → canvas/ảnh.
- **StPageFlip** (`page-flip`, MIT) tạo hiệu ứng lật trang 2 trang trên desktop, 1 trang trên mobile.
- Tối ưu: khi upload PDF, job nền dùng `pdftoppm`/Imagick xuất sẵn ảnh WebP từng trang (1x, 2x) → flipbook tải ảnh nhẹ, không phải render PDF trên trình duyệt yếu; PDF gốc chỉ để tải về.
- Lazy-load trang kế tiếp, deep-link `#page=5`.

### 4.4 Quản trị (Filament)

- Issues: tạo số, upload bìa + PDF, nút "Xuất ảnh trang", Xem trước, Xuất bản/hẹn giờ.
- Articles: form theo đúng khuôn (kicker, title, deck, 2 subhead+body, callout, ảnh kèm caption), chọn layout + tông nền, kéo thả sắp xếp thứ tự trong số.
- Media: ảnh tự resize/WebP, bắt buộc nhập alt.
- Phân quyền: Admin / Editor (chỉ sửa bài nháp) / Viewer.

## 5. Nhập nội dung Issue 01 từ PDF

1. Đã trích được toàn bộ văn bản 16 trang (pdftotext) → script seeder chuyển thành 15 bài + bìa theo bảng 1.1.
2. Trích ảnh gốc trong PDF (PyMuPDF `extract_image`) → `article_images` (mỗi trang 1–3 ảnh).
3. Lưu PDF gốc làm bản flipbook/tải về của Issue 01.
4. Tạo thêm Issue 02 mẫu (nội dung giả lập) để kiểm tra kho lưu trữ nhiều số.
5. Ngôn ngữ: PDF là tiếng Anh. Đề xuất cột `locale` (vi/en) ngay từ đầu nếu muốn bản tiếng Việt song song.

## 6. Lộ trình vibe-code (mỗi bước chạy được ngay)

| Giai đoạn | Việc | Kết quả kiểm tra |
|---|---|---|
| **1. Khung** (0,5 ngày) | `composer create-project laravel/laravel`, Tailwind + Alpine, design tokens (màu/font mục 1.3–1.4), layout master (header SWINVIBES, footer) | Trang chủ tĩnh đúng nhận diện |
| **2. Dữ liệu** (0,5 ngày) | Migration + model Issue/Article/Image/Category, seeder Issue 01 từ PDF | `php artisan migrate --seed` có 16 bản ghi |
| **3. Site công khai** (1–1,5 ngày) | Trang chủ, kho số, mục lục số, trang bài (6 layout), chủ đề, tìm kiếm | Đọc trọn Issue 01 trên desktop + mobile |
| **4. Flipbook** (1 ngày) | Job xuất ảnh trang, PDF.js + StPageFlip, nút tải PDF | Lật 16 trang mượt, bàn phím, deep-link |
| **5. Admin** (1 ngày) | Filament resources, upload, sắp xếp, xuất bản/hẹn giờ | Biên tập viên tạo được Issue 02 không cần dev |
| **6. Hoàn thiện** (1 ngày) | SEO (OG image = bìa), sitemap, RSS, cache trang, a11y, Lighthouse ≥ 90, test Pest | Báo cáo test + Lighthouse |
| **7. Triển khai** | Docker/VPS Linux, Nginx, HTTPS, backup DB + storage | Domain chạy thật |

Tổng ≈ 5–6 ngày làm việc cho bản đầu dùng được.

## 7. Kiểm thử tối thiểu

- Feature (Pest): số nháp không hiện ngoài site; bài thuộc số chưa xuất bản trả 404; slug trùng; upload chỉ nhận PDF/ảnh hợp lệ, giới hạn dung lượng; admin bắt buộc đăng nhập.
- Không có route nào yêu cầu mã truy cập (test khẳng định trang đọc + PDF trả 200 cho khách).
- Playwright: mở số → đọc bài → bài sau → mở flipbook → lật trang → tải PDF; viewport mobile.

## 8. Quyết định cần anh/chị chốt

1. Cho xem cấu trúc **download.swin.edu.vn** (ảnh chụp hoặc quyền truy cập) để khớp menu/luồng.
2. Tên miền & nơi chạy (dùng lại `download.swin.edu.vn` hay tên mới, VPS nào).
3. Song ngữ Việt–Anh hay chỉ tiếng Anh.
4. Font thương hiệu chính thức của Swinburne (nếu có) hay dùng Be Vietnam Pro.
5. Bản quyền ảnh: PDF ghi ảnh lấy từ newsletter Swinburne Vietnam và có "Proofing note" yêu cầu xác nhận lại thông tin liên hệ trước khi phát hành → cần duyệt nội dung trước khi public.
6. Có cần thống kê lượt đọc (GA4/Plausible) thay cho việc thu thập thông tin qua "mã" không.
