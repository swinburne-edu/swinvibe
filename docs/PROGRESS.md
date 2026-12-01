# Tiến độ SWIN VIBES

## Sprint 7 – Bảo mật, sao lưu, triển khai, bàn giao (01/12/2026) ✅

**Đã làm**
- **Bảo mật CMS** (`setup:security`): mật khẩu ≥ 12 ký tự (chữ + số/ký hiệu), khoá tài khoản khi sai **quá 5 lần**, tắt tự đăng ký, 2FA cho Administrator + Tổng biên tập khi `SV_ENFORCE_TFA=true`; ảnh tối đa 10 MB.
- **Vá lỗ hổng phát hiện khi rà soát:** vai trò Public đọc được `directus_files` ⇒ khách liệt kê được mọi file và **tải được PDF của Issue 01 chưa xuất bản** (đã kiểm chứng). Đã bỏ toàn bộ quyền Public; site phục vụ ảnh/PDF qua proxy `/assets/:id` bằng token phía server, chỉ nhận UUID + preset hợp lệ.
- **Sao lưu & khôi phục** không Docker: `backup` (mysqldump gzip + uploads tar.gz + snapshot + manifest checksum/số dòng, giữ 14 bản), `restore` (mặc định vào DB kiểm tra riêng; ghi đè thật cần `--into-live --yes`, giữ lại uploads cũ).
- **Triển khai không Docker**: [TRIEN_KHAI.md](TRIEN_KHAI.md) (Ubuntu + Node 24 + PM2 + Nginx + MySQL + certbot + cron), `deploy/ecosystem.config.cjs`, `deploy/nginx/swinvibes.conf`, `cms/.env.production.example`, `site/.env.production.example`.
- **`check:prod`**: 24 mục kiểm tra sẵn sàng production.
- **Hướng dẫn biên tập viên** có 8 ảnh chụp thật: [HUONG_DAN_BIEN_TAP.md](HUONG_DAN_BIEN_TAP.md).

**Kiểm thử**
- Unit 31/31 (gồm phân tích PDF thật). Tích hợp: access 20/20, media **14/14** (thêm: CMS không công khai, ảnh > 10 MB bị xoá), builder 8/8, import 7/7, site **12/12** (thêm: ảnh qua proxy, preset lạ 400, file không tồn tại 404, CMS trả 403 cho khách, trang không trỏ tới CMS), **security 6/6** (mới), **backup 6/6** (mới: khôi phục khớp 12 bảng + 102 file, chặn ghi đè DB thật, phát hiện checksum sai).
- Nginx: `nginx -t` **đạt** (Nginx 1.30 của Laragon, chứng chỉ tự ký tạm, cổng test). PM2: file cấu hình nạp được.
- `check:prod` trên máy dev: 14/24 đạt — 10 mục chưa đạt đều là cấu hình dev (http, root, user test, 2FA tắt…), sẽ đạt khi điền theo `.env.production.example`.

**Chưa kiểm chứng / còn tồn**
- Chưa chạy thử trên máy chủ Linux thật (PM2, Nginx, certbot, cron) — máy dev là Windows, không có Docker theo yêu cầu.
- 2FA mới cấu hình và kiểm tra trạng thái policy, chưa thử đăng nhập bằng mã OTP.
- Sao lưu đang nằm cùng máy (`backups/`) — production cần chép sang nơi khác.
- Khoá tài khoản xảy ra ở **lần sai thứ 6** (hành vi của Directus với `auth_login_attempts=5`).

## Sprint 6 – Site người đọc, kết nối & cache (30/11–01/12/2026) ✅

**Đã làm**
- **Site Nuxt 4.7 (SSR)** trong `site/` ([README](../site/README.md)): trang chủ số mới nhất, kho các số, mục lục số, trang bài theo khuôn tạp chí, **bản lật trang** (StPageFlip, bàn phím, `#page=N`), chủ đề, tìm kiếm, sitemap.xml, feed.xml (RSS), robots.txt, SEO/OpenGraph/canonical, dark mode, responsive (375px không cuộn ngang).
- Đọc CMS bằng **token Site Reader chỉ ở server**; rich text lọc sanitize-html; header bảo mật.
- **Cache 1 giờ + webhook revalidate**: CMS (`swinvibes-workflow/revalidate.js`) gọi `POST /api/revalidate` khi nội dung đã xuất bản thay đổi hoặc bị gỡ.
- Vá: không ai tạo số ở thẳng trạng thái Xuất bản (bỏ qua kiểm tra); câu trích in hoa được viết hoa đầu mỗi câu khi nhập; công cụ `npm run demo:up/down`.

**Kiểm thử**
- CMS `npm test`: 31/31. `test:site` (mới): **12/12** — webhook đưa số mới lên trang chủ; mục lục, bài, bản lật trang; XSS bị lọc; bài nháp không lộ (trang/API/tìm kiếm/sitemap); RSS/robots/tìm kiếm; cache thật sự phục vụ bản cũ khi sửa thẳng DB; **sửa trong CMS → site cập nhật sau 1,9 giây**; gỡ bài → 404; token không lộ trong HTML/JS; revalidate sai secret → 401.
- Hồi quy: `test:access` 20/20, `test:media` 13/13 (thêm test file dùng chung), `test:builder` 8/8, `test:import` 7/7.
- Đã xem trên trình duyệt (số DEMO tạm, đã gỡ): trang chủ, trang bài (khớp bản in), bản lật trang 2 trang/lần, giao diện điện thoại.

**Lỗi phát hiện & đã sửa**
1. Revalidate báo "đã xoá" nhưng cache vẫn còn (`prefixStorage().clear()` của Nitro không xoá với driver bộ nhớ) → xoá từng khoá và kiểm tra lại.
2. **Sự cố dữ liệu (đã khôi phục):** khi dựng số DEMO dùng chung ảnh bìa với Issue 01, hook media chuyển file ảnh bìa (file "lẻ" từ Sprint 1) sang thư mục DEMO; lần dọn DEMO xoá luôn file đó → Issue 01 mất ảnh bìa. Đã khôi phục bằng đúng ảnh gốc trích từ PDF (cùng file seed ban đầu); Issue 01 lại đạt kiểm tra. Đã sửa gốc rễ: hook chỉ chuyển file không được nơi khác tham chiếu (có test hồi quy); script DEMO chỉ xoá file `swinvibes-990-*`.
3. Tiêu đề tab thiếu "· SWIN VIBES".

**Còn tồn / cần quyết định**
- Issue 01 vẫn "Đang làm" → site công khai trống cho tới khi anh/chị xuất bản số.
- Ảnh bìa trên site dùng preset `cover` (cắt dọc từ ảnh ngang) — cân nhắc dùng trang 1 của PDF làm bìa.
- Node 22.17.1 thấp hơn mức Nuxt khuyến nghị (≥ 22.22.3).
- Ảnh/PDF tải trực tiếp từ CMS (`/assets`); production nên đặt sau CDN/proxy.
- Chưa commit/push Sprint 6.

## Sprint 5 – Nhập Issue 01 từ PDF (30/11/2026) ✅

**Đã làm**
- Công cụ **Nhập từ PDF** (spec 6.7): `cms/extensions/swinvibes-api/pdf-import/` (`extract.mjs` → `parse.js` → `worker.mjs` → `apply.js`), endpoint `POST /swinvibes/issues/:id/import-pdf`, nút trong module Dựng số báo.
- **Issue 01 đã đủ 16 trang** nhập từ PDF gốc, đúng bố cục từng trang (bìa, 11 trang 2 ảnh, 2 trang 1 ảnh lớn, 1 poster, trang liên hệ), đúng tông nền, 30 ảnh gốc (có alt) trong `Số 01 / Ảnh`; **16/16 bài Đã duyệt**; kiểm tra trước xuất bản **đạt** (0 lỗi, 1 cảnh báo: trang 2 không có kicker — đúng như PDF).
- Helper `contentFields()` dùng chung để đọc khối M2A đúng cách.
- Preview: không lặp ảnh chính ở bố cục 2 ảnh / liên hệ.

**Kiểm thử**
- `npm test`: 27/27 (thêm 5 test bộ phân tích; test PDF thật chạy khi đặt `SV_SAMPLE_PDF` — đã chạy, đạt).
- `npm run test:import`: 7/7 (401/403 không để lại file/400, dry-run, nhập đúng cấu trúc + alt + thư mục, chạy lại không trùng, replace giữ bài đã duyệt, preview dùng ID file thật).
- `test:access` 20/20, `test:media` 12/12, `test:builder` 8/8 vẫn đạt.
- Đã xem trên trình duyệt: module Dựng số 01 hiển thị 16/16 trang có bài, 16 bài đã duyệt; preview trang 7 khớp PDF.
- Lỗi phát hiện & đã sửa: (1) ghép nhầm dòng cột trái + phải cùng độ cao; (2) hộp nhấn/danh sách thụt lề bị lẫn vào thân bài; (3) câu trích in hoa bị hiểu là nhãn; (4) ảnh rộng bị nhận là poster; (5) **bộ kiểm tra và preview đọc nhầm ID hàng nối thay vì ID file của bộ ảnh** (lỗi từ Sprint 4, chỉ lộ ra khi có bộ ảnh thật).

**Còn tồn / cần anh/chị quyết định**
- Issue 01 đang ở "Đang làm", **chưa chuyển Sẵn sàng/Xuất bản** — PDF có ghi chú hiệu đính yêu cầu xác nhận lại thông tin liên hệ và tên vai trò trước khi phát hành.
- Alt ảnh tự sinh dạng "Ảnh minh hoạ bài …" — nên viết lại mô tả cụ thể.
- Bộ phân tích tối ưu cho khuôn SWIN VIBES; PDF khác khuôn sẽ cần rà nhiều hơn (cảnh báo hiển thị sau khi nhập).

## Sprint 4 – Trải nghiệm biên tập (30/11/2026) ✅

**Đã làm**
- Module Vue **"Dựng số báo"** (`cms/extensions/swinvibes-issue-builder`): bảng trang kéo-thả có thumbnail PDF, trạng thái màu, ô chọn trang cho bàn phím, thêm bài vào ô trống, thêm/bớt trang, nút Kiểm tra / Xem trước / chuyển trạng thái. Đã gắn vào thanh module ngay sau "Nội dung".
- Endpoint `cms/extensions/swinvibes-api`: readiness, reorder (giao dịch, tôn trọng quyền), preview bài/số (HTML phong cách tạp chí, CSP không script, sanitize-html).
- **Live Preview** trong màn hình soạn bài và số báo.
- **Kiểm tra trước xuất bản** (spec 6.4) dùng chung cho endpoint và hook; chặn chuyển số sang Sẵn sàng/Xuất bản khi còn lỗi.
- `cms/scripts/setup-studio.mjs` (preview URL + module bar).

**Kiểm thử**
- `npm test`: 22/22 (thêm 7 test kiểm tra trước xuất bản, 4 test preview/XSS).
- `npm run test:access`: 20/20 (thêm: số chưa đạt kiểm tra bị chặn kèm danh sách lỗi; bổ sung bìa + PDF thì đạt).
- `npm run test:builder`: 8/8 (readiness 401/quyền, hoán đổi trang, Biên tập viên bị chặn dời bài đã duyệt và **không ghi nửa chừng**, chặn bài số khác/ID trùng/dữ liệu sai/khách, preview 401/403, CSP + XSS bị vô hiệu, mục lục theo quyền, cấu hình module).
- `npm run test:media`: 12/12 vẫn đạt.
- Đã xem trực tiếp trên trình duyệt: module Dựng số 01 hiển thị 16 ô trang với ảnh trang PDF; nút Kiểm tra liệt kê 16 lỗi đúng thực tế (Issue 01 mới có 2/16 bài, đang Nháp); Live Preview hiển thị trong màn hình soạn bài.
- Sửa lỗi phát hiện khi test: sanitizer làm rơi `rel/target` của link; dọn thư mục test bị sót.

**Còn tồn**
- Issue 01 mới có 2/16 bài → Sprint 5 nhập đủ 16 trang từ PDF.
- Directus hiện hộp thoại xác nhận chủ sở hữu/giấy phép BSL — đã bấm "Remind Later", **cần anh/chị tự xác nhận** điều khoản.
- Live Preview cập nhật sau khi bấm Lưu (chưa xem bản nháp chưa lưu).
- Liên kết ngoài chỉ kiểm tra định dạng, chưa kiểm tra còn sống (HTTP).

## Sprint 3 – Media & flipbook (30/11/2026) ✅

**Đã làm**
- Trường mới cho `issues`: `flipbook_status`, `flipbook_regenerate`, `flipbook_generated_at`, `flipbook_error`, `folder`.
- `cms/scripts/setup-media.mjs`: 6 preset ảnh, `/assets` chỉ nhận preset; thư mục gốc "Số báo", "Thư viện chung", "Thương hiệu & logo"; bookmark "Ảnh thiếu mô tả (alt)" trong thư viện file.
- Hook `cms/extensions/swinvibes-media`: thư mục theo số, tự chuyển file vào thư mục, kiểm tra chữ ký file upload, PDF → ảnh trang WebP (lớn + thumbnail) chạy trong tiến trình con, tạo lại / gỡ PDF / xử lý lỗi an toàn.
- Bỏ SVG khỏi danh sách upload cho phép. Thiết kế/Media được bật "Tạo lại ảnh trang".
- **Issue 01 đã có flipbook thật: 16 trang**, PDF gốc nằm trong `Số báo / Số 01 – NOVEMBER 2026 / PDF`.

**Kiểm thử**
- `npm test`: 11/11 (thêm 4 test media: nhận diện file, phát hiện giả mạo, tên thư mục, pipeline render).
- `npm run test:media`: 12/12 (thư mục, flipbook 3 trang, thuộc tính file, preset/asset công khai, chặn ghi trường hệ thống, tạo lại, **API không nghẽn khi render 40 trang**, PDF hỏng, gỡ PDF, upload giả mạo, chặn SVG, chuyển ảnh bìa).
- `npm run test:access`: 18/18 vẫn đạt sau thay đổi.
- Lỗi phát hiện & đã sửa: (1) khoá id số/chuỗi lệch giữa filter và action làm flipbook không chạy; (2) render trong tiến trình Directus làm API trả 503 "Under pressure" ~24 giây → chuyển sang tiến trình con.

**Còn tồn**
- File (kể cả PDF/ảnh của số chưa xuất bản) đọc được công khai nếu biết UUID — UUID khó đoán, chấp nhận ở giai đoạn này; nếu cần chặt hơn thì phục vụ ảnh qua Nuxt proxy.
- Giới hạn dung lượng riêng cho ảnh (10 MB) chưa áp; hiện dùng giới hạn chung 50 MB.
- Production nhiều instance: nên chuyển render sang hàng đợi/worker riêng (Redis) thay vì tiến trình con trong Directus.

## Sprint 2 – Phân quyền & workflow (30/11/2026) ✅

**Đã làm**
- `cms/scripts/setup-access.mjs`: 5 vai trò + policy (Tổng biên tập 105, Biên tập viên 90, Cộng tác viên 80, Thiết kế/Media 47, Site Reader 26 quyền), Public chỉ đọc file; user Site Reader với token tĩnh (`SITE_READER_TOKEN` trong `.env`); ngôn ngữ Studio mặc định vi-VN. Chạy lại an toàn (quyền được dựng lại).
- Hook `cms/extensions/swinvibes-workflow`: luật chuyển trạng thái bài/số theo vai trò, bắt buộc ghi chú khi yêu cầu sửa, tự sinh slug/excerpt/phút đọc/search_text, chặn sửa khối & junction của bài đã khoá, xoá số còn bài → 400 thân thiện, xuất bản số → xuất bản bài đã duyệt, cron hẹn giờ mỗi phút, thông báo trong Studio.
- `cms/scripts/setup-i18n.mjs`: nhãn tiếng Việt cho 111 trường.
- Đổi collation mặc định của DB `swinvibes` sang `utf8mb4_0900_ai_ci` cho khớp các bảng (hết cảnh báo lệch collation).
- Tính lại phút đọc/tóm tắt cho 2 bài mẫu cũ; snapshot schema cập nhật.

**Kiểm thử**
- `npm test`: 7/7 unit test luật workflow đạt.
- `npm run test:access -- --with-scheduler`: 19/19 kịch bản tích hợp đạt (phân quyền từng vai trò, IDOR giữa 2 cộng tác viên, luồng duyệt 2 vòng, thông báo, khoá bài đã duyệt, quyền theo cột của Thiết kế, Site Reader/Public, xuất bản số, hẹn giờ, xoá số).
- Đã sửa 1 lỗi phát hiện khi test: race condition làm mất thông báo khi có request bị từ chối chạy xen giữa.

**Còn tồn**
- 2FA cho Tổng biên tập đang tắt ở dev (`SV_ENFORCE_TFA=false`) — bật khi lên production.
- Email thông báo chưa cấu hình (chỉ có thông báo trong Studio).
- Các user test `sv-*@example.com` đang tồn tại trên DB dev (`npm run test:access -- --remove-users` để xoá).
- Kiểm tra trước xuất bản đầy đủ (mục 6.4: bìa, PDF, alt ảnh, đủ trang) để Sprint 4.

## Sprint 1 – Nền tảng CMS (30/11/2026) ✅

**Đã làm**
- Cài Directus 11.17.4 trong `cms/`, database MySQL 8.4 `swinvibes` (Laragon), tài khoản admin test cục bộ (thông tin trong `cms/.env`, không commit).
- `cms/scripts/setup-schema.mjs` tạo 29 collections (4 nhóm thư mục + 19 bảng nội dung/khối/cấu hình + 6 junction), 31 relations, 5 index MySQL. Chạy lại không tạo trùng (đã kiểm tra).
- `cms/scripts/seed-sample.mjs`: Issue 01, 2 bài (trang 03 và 13) có khối hai cột, câu trích, danh sách; 14 chủ đề; 2 ảnh trích từ PDF; cài đặt chung (hotline, 4 cơ sở).
- `cms/schema/snapshot.yaml` đã xuất.

**Đã kiểm tra**
- Đọc lại bài kèm khối/chủ đề qua API: đúng.
- Xoá số còn bài → bị chặn. Slug trùng trong cùng số → bị chặn (400).
- Khách chưa đăng nhập gọi `/items/articles` → 403 (chưa mở quyền Public; sẽ làm ở Sprint 2).
- Form soạn bài trong Studio hiển thị đủ nhóm trường và trình soạn khối.

**Còn tồn / chuyển sang Sprint 2**
- Xoá số còn bài trả lỗi 500 (lỗi FK thô) → cần hook trả thông báo 400 thân thiện.
- Nhãn trường đang tiếng Anh (ghi chú đã tiếng Việt) → thêm bản dịch nhãn tiếng Việt.
- Chưa có vai trò/quyền, workflow, tự sinh slug/excerpt/reading_minutes.
- Lần đăng nhập đầu Studio hiện hộp thoại thiết lập dự án của Directus (cần người dùng tự xác nhận điều khoản/giấy phép).
- Thư mục chưa phải git repo — chưa commit.
