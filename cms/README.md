# SWIN VIBES CMS (Directus 11 + MySQL 8.4)

Đặc tả: [../docs/PHUONG_AN_CMS.md](../docs/PHUONG_AN_CMS.md)

## Chạy lần đầu (máy dev, Laragon)

```powershell
cd C:\laragon\www\swinvibe\cms
npm install
copy .env.example .env      # rồi điền SECRET, ADMIN_PASSWORD
mysql -uroot -e "CREATE DATABASE IF NOT EXISTS swinvibes CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"
npx directus bootstrap      # tạo bảng hệ thống + tài khoản admin
npx directus start          # http://localhost:8055/admin
```

Ở terminal khác (Directus đang chạy):

```powershell
npm run setup:schema        # tạo collections/fields/relations + index MySQL (chạy lại an toàn)
npm run seed:sample -- path\to\cover.jpg path\to\gateway.jpg   # dữ liệu mẫu Issue 01 (ảnh tuỳ chọn)
npm run setup:access        # vai trò, policy, phân quyền, user Site Reader + token (Sprint 2)
npm run setup:i18n          # nhãn trường tiếng Việt
npm run setup:media         # preset ảnh, thư mục gốc, bookmark "Ảnh thiếu mô tả" (Sprint 3)
npm run setup:studio        # Live Preview + module "Dựng số báo" trên thanh module (Sprint 4)
npm run build:extensions    # build module Vue (chỉ cần khi sửa extensions/swinvibes-issue-builder/src)
```

## Kiểm thử

```powershell
npm test                                   # unit test luật workflow (không cần server)
npm run test:access                        # test tích hợp phân quyền + workflow (cần Directus đang chạy)
npm run test:access -- --with-scheduler    # thêm test hẹn giờ xuất bản (~1 phút)
npm run test:access -- --remove-users      # xoá các user test sv-*@example.com
npm run test:media                         # test media & flipbook (cần user test từ test:access)
npm run test:builder                       # test endpoint kiểm tra / sắp trang / preview
npm run test:import                        # test "Nhập từ PDF" (PDF tổng hợp 3 trang)
npm run test:site                          # end-to-end CMS → site Nuxt (cần site chạy ở :3000, xem ../site/README.md)
npm run demo:up / demo:down                # số 990 "DEMO" (chép Issue 01) để xem giao diện site, rồi gỡ
$env:SV_SAMPLE_PDF="C:\path\SWIN_VIBES.pdf"; npm test   # thêm test phân tích trên PDF thật
```

`test:access` tự tạo user test cho từng vai trò (mật khẩu `TEST_USER_PASSWORD` trong `.env`), chạy trên một số báo tạm rồi dọn dẹp. **Không chạy trên production.**

## Vai trò & workflow (Sprint 2)

| Vai trò | Quyền chính |
|---|---|
| Tổng biên tập | Toàn quyền nội dung; duyệt / yêu cầu sửa / xuất bản / lưu trữ; chuyển số sang Sẵn sàng / Xuất bản |
| Biên tập viên | Tạo bài; sửa mọi bài ở Nháp / Chờ duyệt / Yêu cầu sửa; gửi duyệt; sửa số ở Lên kế hoạch / Đang làm |
| Cộng tác viên | Chỉ thấy và sửa bài **của mình** khi Nháp / Yêu cầu sửa; gửi duyệt |
| Thiết kế / Media | Toàn quyền file; chỉ sửa bìa, PDF, ảnh chính, chú thích ảnh, khối ảnh |
| Site Reader (API) | Không vào Studio; token tĩnh chỉ đọc nội dung **đã xuất bản và đã tới giờ** — dùng phía server Nuxt |
| Public | Chỉ đọc file (`/assets/:id`) để hiển thị ảnh; không đọc được nội dung qua API |

Hook `extensions/swinvibes-workflow` (luật nằm trong `lib.js`):
- Luồng bài: `draft → in_review → (changes_requested ↔ in_review) → approved → published → archived`; chỉ Tổng biên tập vào `changes_requested/approved/published/archived`; yêu cầu sửa bắt buộc có ghi chú.
- Luồng số: `planning → in_production → ready → published → archived`; xuất bản số tự xuất bản các bài `approved` trong số.
- Hẹn giờ: đặt `approved` + `published_at` tương lai → cron mỗi phút tự xuất bản.
- Tự sinh: slug (bỏ dấu tiếng Việt), excerpt từ sapo, `reading_minutes`, `search_text`.
- Chặn sửa khối nội dung / junction của bài đã khoá; xoá số còn bài → lỗi 400 rõ ràng.
- Thông báo trong Studio: gửi duyệt → Tổng biên tập; yêu cầu sửa / duyệt / xuất bản → tác giả.

## Media & flipbook (Sprint 3)

Hook `extensions/swinvibes-media` (luật thuần trong `media-lib.js`, render trong tiến trình con `render-worker.mjs`):
- Tạo số → tự tạo thư mục `Số báo / Số 01 – NOVEMBER 2026 / {Ảnh, PDF, Trang flipbook}`; ảnh bìa, PDF, ảnh chính của bài được chuyển vào đúng thư mục (nếu file chưa nằm trong thư mục nào).
- Gắn PDF vào số (hoặc bật **Tạo lại ảnh trang**) → render mỗi trang thành WebP ~1654px + thumbnail 400px, lưu vào `flipbook_pages` (`[{page, image, thumb, width, height}]`), cập nhật `page_count`, `flipbook_status` (`processing → done | error`). Lỗi → giữ bản flipbook cũ, không để lại file rác. Gỡ PDF → xoá ảnh trang.
- Render chạy ở **tiến trình con** nên API không bị nghẽn (đo: request chậm nhất 21 ms khi render 16 trang). Cấu hình: `FLIPBOOK_SCALE`, `FLIPBOOK_MAX_PAGES`, `FLIPBOOK_TIMEOUT_MS`.
- Upload được kiểm tra chữ ký file (JPEG/PNG/WebP/PDF); khai sai loại → file bị xoá. SVG không được phép upload (rủi ro XSS).
- `/assets` chỉ cho phép preset: `thumb`, `card`, `content`, `hero`, `cover`, `og` (vd `/assets/<id>?key=card`).
- Các trường `flipbook_*`, `folder` do hệ thống ghi — API bỏ qua nếu người dùng cố gửi.

## Dựng số báo, xem trước, kiểm tra trước xuất bản (Sprint 4)

- **Module "Dựng số báo"** (`/admin/issue-builder`, extension `swinvibes-issue-builder`): bảng ô trang có thumbnail trang PDF, thẻ bài màu theo trạng thái, kéo-thả đổi trang (thả vào ô có bài = hoán đổi), ô chọn "Trang" trên mỗi thẻ cho người dùng bàn phím, thêm bài vào ô trống, thêm/bớt trang, nút Kiểm tra / Xem trước / chuyển trạng thái số.
- **Endpoint** (`swinvibes-api`, mount `/swinvibes`, bắt buộc đăng nhập, kiểm quyền bằng quyền của người gọi):
  - `GET /swinvibes/issues/:id/readiness` — danh sách lỗi / cảnh báo.
  - `POST /swinvibes/issues/:id/reorder` `{ positions: [{ id, position }] }` — đổi trang trong 1 giao dịch; nếu một bài không được phép sửa (vd. Biên tập viên với bài đã duyệt) thì huỷ toàn bộ.
  - `GET /swinvibes/preview/articles/:id`, `GET /swinvibes/preview/issues/:id` — HTML xem trước theo phong cách tạp chí; CSP cấm mọi script, rich text qua sanitize-html, `noindex`.
- **Live Preview** trong màn hình soạn bài/số dùng các URL preview trên (đổi sang Nuxt sau bằng `PREVIEW_BASE_URL` + `npm run setup:studio`).
- **Kiểm tra trước xuất bản** (`swinvibes-workflow/readiness.js`): có tiêu đề, ảnh bìa + alt, PDF + flipbook xong; mỗi trang 1..page_count có đúng 1 bài; không bài nào ngoài phạm vi / chưa xếp trang; mọi bài Đã duyệt; có slug, không trùng; ảnh chính/khối ảnh/bộ ảnh có alt; liên kết hợp lệ (http/https, /đường-dẫn, #, mailto, tel). Thiếu kicker/sapo/chuyên mục/khối nội dung là **cảnh báo**. Chuyển số sang **Sẵn sàng** hoặc **Xuất bản** sẽ bị chặn (400, liệt kê lỗi) nếu còn lỗi; cron hệ thống không bị chặn.

## Nhập từ PDF (Sprint 5)

Nút **Nhập từ PDF** trong module Dựng số báo (hoặc `POST /swinvibes/issues/:id/import-pdf`):
- Phân tích PDF của số trong tiến trình con (`swinvibes-api/pdf-import/worker.mjs`): chữ + toạ độ + cỡ chữ (pdf.js), ảnh nhúng (giải mã → JPEG), màu nền trang (lấy mẫu từ bản render nhỏ).
- `parse.js` nhận diện theo khuôn SWIN VIBES: bìa (masthead ≥ 40pt), kicker, tiêu đề, sapo, chú thích ảnh, tiêu đề phụ + thân bài **hai cột** (không ghép dòng qua khe giữa), hộp cuối trang → **hộp nhấn** (`LABEL / …`, `LABEL: …`, `NHÃN IN HOA Câu…`), **câu trích** (câu thường / in hoa), **danh sách** (`Mục: chi tiết`); bố cục `cover | two_photo | hero_photo | poster | contact`; chuyên mục lấy từ chân trang.
- Tạo bài **Nháp** bằng quyền của người bấm (kiểm tra quyền tạo bài trước khi upload ảnh). Ảnh vào `Số NN / Ảnh`, có mô tả (alt) tự sinh từ chú thích/tiêu đề — biên tập viên nên rà lại.
- `mode: "empty"` (mặc định) bỏ qua trang đã có bài; `mode: "replace"` chỉ thay bài **Nháp**, không đụng bài đã gửi/duyệt; `dryRun: true` chỉ xem kế hoạch.
- Ghi chú hiệu đính cuối PDF (proofing note) không nhập, chỉ báo trong cảnh báo.

## Kết nối site & cache (Sprint 6)

- Site người đọc: [../site/README.md](../site/README.md).
- `swinvibes-workflow/revalidate.js`: khi nội dung **đã xuất bản** (bài, số, trang tĩnh, khối của bài đã xuất bản) hoặc cấu hình site/chủ đề thay đổi — kể cả **gỡ** một mục đang xuất bản — gọi `POST SITE_REVALIDATE_URL` với header `x-revalidate-secret: SITE_REVALIDATE_SECRET`. Gom nhiều thay đổi trong 1,5 giây thành 1 lần gọi. Sửa bài nháp không gọi.
- Không ai (kể cả Admin) tạo được số báo ở thẳng trạng thái Sẵn sàng/Xuất bản — bắt buộc qua kiểm tra trước xuất bản.
- Hook media chỉ chuyển file "lẻ" vào thư mục số khi file đó **không được nơi nào khác dùng** (tránh xoá nhầm media dùng chung khi dọn thư mục một số).

## Bảo mật, sao lưu, triển khai (Sprint 7)

```powershell
npm run setup:security      # mật khẩu ≥ 12 ký tự (chữ + số/ký hiệu), khoá khi sai quá 5 lần, tắt tự đăng ký, 2FA theo SV_ENFORCE_TFA
npm run backup              # backups/<thời điểm>/: db.sql.gz, uploads.tar.gz, snapshot.yaml, manifest.json (checksum, số dòng)
npm run restore -- <tên>    # mặc định khôi phục vào DB "<DB>_restore_check" (an toàn); ghi đè thật: --into-live --yes
npm run check:prod          # danh sách kiểm tra sẵn sàng production (thoát mã 1 nếu còn mục chưa đạt)
npm run test:security       # mật khẩu, khoá tài khoản, tự đăng ký, khách không đọc được gì
npm run test:backup         # diễn tập: sao lưu → khôi phục vào DB tạm → so khớp → dọn
```

- **Public không còn quyền nào trên CMS** (trước đây đọc được `directus_files` ⇒ ai cũng liệt kê được file và tải PDF của số chưa xuất bản). Ảnh/PDF cho người đọc đi qua proxy `/assets/:id` của site (token phía server, chỉ nhận preset hợp lệ).
- Ảnh tối đa `MAX_IMAGE_UPLOAD_MB` (10), PDF theo `FILES_MAX_UPLOAD_SIZE` (50mb).
- Triển khai không Docker (PM2 + Nginx + MySQL): [../docs/TRIEN_KHAI.md](../docs/TRIEN_KHAI.md), cấu hình mẫu `.env.production.example`, `../deploy/`.
- Hướng dẫn cho biên tập viên: [../docs/HUONG_DAN_BIEN_TAP.md](../docs/HUONG_DAN_BIEN_TAP.md).

Production: đặt `SV_ENFORCE_TFA=true` rồi chạy lại `npm run setup:access` để bắt buộc 2FA cho Tổng biên tập.

Hoặc dựng schema từ snapshot đã lưu: `npm run schema:apply` rồi `npm run setup:schema` (để thêm index tổng hợp/FULLTEXT mà snapshot không chứa).

## Sau khi sửa schema trong Studio

```powershell
npm run schema:snapshot     # cập nhật schema/snapshot.yaml rồi commit
```

## Cấu trúc

```
cms/
  .env.example          cấu hình mẫu (KHÔNG commit .env)
  schema/snapshot.yaml  schema Directus đã phiên bản hoá
  scripts/
    setup-schema.mjs    định nghĩa content model (nguồn gốc của schema)
    seed-sample.mjs     dữ liệu mẫu
    lib/directus.mjs    helper REST
  extensions/           extension tuỳ biến (Sprint 4: Issue Builder, Live Preview)
  uploads/              file upload local
```

## Content model (Sprint 1)

| Nhóm | Collections |
|---|---|
| Nội dung | `issues`, `articles` (block M2A `content`), `pages` |
| Phân loại | `categories`, `tags`, `contributors` |
| Khối nội dung | `block_section`, `block_two_columns`, `block_image`, `block_gallery`, `block_callout`, `block_pull_quote`, `block_list`, `block_event`, `block_embed`, `block_contact` |
| Cấu hình site | `settings` (singleton), `navigation`, `redirects` |
| Junction (ẩn) | `articles_content`, `pages_content`, `articles_contributors`, `articles_categories`, `articles_tags`, `block_gallery_files` |

Index MySQL thêm ngoài Directus: `UNIQUE(issue_id, slug)`, `(status, published_at)` trên articles/issues, `(issue_id, position)`, `FULLTEXT(title, deck, excerpt, search_text)`.
Xoá một số báo còn bài sẽ bị DB chặn (FK `NO ACTION`).
