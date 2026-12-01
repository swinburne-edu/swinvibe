# SWIN VIBES — site người đọc (Nuxt 4, SSR)

Đọc nội dung **đã xuất bản** từ CMS Directus (`../cms`) bằng token chỉ đọc của user "Site Reader (API)" — token chỉ dùng phía server, không bao giờ gửi xuống trình duyệt. Đọc tự do, không đăng nhập, không nhập mã.

## Chạy

```powershell
cd C:\laragon\www\swinvibe\site
npm install
copy .env.example .env      # điền NUXT_DIRECTUS_TOKEN (= SITE_READER_TOKEN trong cms/.env) và NUXT_REVALIDATE_SECRET (= SITE_REVALIDATE_SECRET trong cms/.env)
npm run build
npm start                   # http://localhost:3000  (dev: npm run dev)
```

> Nuxt 4.7 khuyến nghị Node ≥ 22.22.3; máy dev hiện chạy 22.17.1 vẫn build/chạy được nhưng nên nâng Node khi triển khai.

## Trang

| URL | Nội dung |
|---|---|
| `/` | Số mới nhất (bìa, nút đọc / lật trang / tải PDF), các bài trong số, các số trước |
| `/so` | Kho các số theo năm |
| `/so/:issue` | Mục lục số, bản lật trang, tải PDF |
| `/so/:issue/:article` | Bài đọc theo khuôn tạp chí (tông nền, khối nội dung, trang trước/sau, chủ đề) |
| `/so/:issue/flipbook` | Bản lật trang (StPageFlip), phím ←/→, `#page=N` |
| `/chu-de`, `/chu-de/:slug` | Đọc theo chủ đề |
| `/tim-kiem?q=` | Tìm kiếm (không cache, `noindex`) |
| `/sitemap.xml`, `/feed.xml`, `/robots.txt` | SEO / RSS |

## Cache & cập nhật

- Trang và API được cache 1 giờ (`routeRules` SWR + `defineCachedEventHandler`).
- Khi nội dung **đã xuất bản** thay đổi (hoặc vừa bị gỡ), CMS gọi `POST /api/revalidate` (header `x-revalidate-secret`) → xoá toàn bộ cache → lần truy cập sau lấy bản mới. Đo được: sửa bài → site cập nhật sau ~2 giây.
- Sửa bài nháp không gọi webhook.

## Bảo mật

- Token Directus chỉ ở server (`runtimeConfig` không public); test xác nhận không có trong HTML hay bundle JS.
- Quyền "chỉ nội dung đã xuất bản và đã tới giờ" do Directus thực thi (Site Reader), site không tự lọc.
- Rich text được lọc bằng sanitize-html ở server trước khi render (`v-html`); tham số đường dẫn được kiểm tra định dạng.
- Header: `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`.

## Cấu trúc

```
site/
  nuxt.config.ts        runtimeConfig, routeRules (cache, header), head
  server/utils/cms.ts   client Directus (token), danh sách field, sanitize, cachedHandler
  server/api/*          home, issues, articles, topics, search, settings, revalidate
  server/routes/*       sitemap.xml, feed.xml, robots.txt
  app/pages/*           các trang ở bảng trên
  app/components/*      SiteHeader/Footer, IssueCard, ArticleCard, ArticleBlocks, FlipbookViewer
  app/assets/main.css   token màu/font theo bản in (có dark mode)
```

Test end-to-end: `../cms/scripts/test-site.mjs` (`npm run test:site` trong `cms/`, cần CMS :8055 và site :3000).
Xem thử giao diện với nội dung thật mà không xuất bản Issue 01: `npm run demo:up` (trong `cms/`) tạo số 990 "DEMO" chép 16 trang Issue 01; `npm run demo:down` để gỡ.
