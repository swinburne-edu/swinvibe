# Triển khai SWIN VIBES (không dùng Docker)

Mô hình: **1 máy chủ Linux** (khuyến nghị Ubuntu 24.04 LTS, 2 vCPU / 4 GB RAM / 40 GB SSD) chạy trực tiếp:

```
Internet ──HTTPS──> Nginx :443 ─┬─> swinvibes.<domain>      → Nuxt site   127.0.0.1:3000 (PM2)
                                └─> cms.swinvibes.<domain>  → Directus    127.0.0.1:8055 (PM2) ──> MySQL 8.4 127.0.0.1:3306
                                                              uploads/ trên đĩa · backups/ hằng ngày (cron)
```

- Chỉ Nginx mở ra Internet (80/443). Directus, Nuxt, MySQL chỉ nghe `127.0.0.1`.
- Trình duyệt **không bao giờ gọi CMS** khi đọc báo: ảnh/PDF đi qua `/assets` của site; CMS chỉ dành cho nhân sự (có thể giới hạn IP/VPN trong Nginx).

## 1. Chuẩn bị máy chủ

```bash
sudo apt update && sudo apt -y upgrade
sudo apt -y install nginx mysql-server git curl ufw certbot python3-certbot-nginx
# Node.js 24 LTS (Nuxt 4.7 cần Node >= 22.22.3)
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash - && sudo apt -y install nodejs
sudo npm i -g pm2
sudo ufw allow OpenSSH && sudo ufw allow 'Nginx Full' && sudo ufw enable
```

MySQL: tạo database và user riêng (không dùng root):

```sql
CREATE DATABASE swinvibes CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER 'swinvibes'@'127.0.0.1' IDENTIFIED BY '<mật-khẩu-dài-ngẫu-nhiên>';
GRANT ALL PRIVILEGES ON swinvibes.* TO 'swinvibes'@'127.0.0.1';
```

## 2. Cài mã nguồn

```bash
sudo mkdir -p /srv/swinvibe && sudo chown $USER /srv/swinvibe
git clone https://github.com/swinburne-edu/swinvibe.git /srv/swinvibe && cd /srv/swinvibe
mkdir -p logs backups

cd cms && npm ci && cp .env.production.example .env   # điền mọi "change-me"
npx directus bootstrap
npm run schema:apply && npm run setup:schema && npm run setup:access && npm run setup:i18n \
  && npm run setup:media && npm run setup:studio && npm run setup:security
# setup:access ghi SITE_READER_TOKEN vào cms/.env (nếu chưa có) — chép giá trị sang site/.env

cd ../site && npm ci && cp .env.production.example .env  # NUXT_DIRECTUS_TOKEN, NUXT_REVALIDATE_SECRET, NUXT_PUBLIC_SITE_URL
npm run build
```

## 3. Chạy bằng PM2

```bash
cd /srv/swinvibe
pm2 start deploy/ecosystem.config.cjs
pm2 save && pm2 startup        # chạy lệnh mà pm2 in ra để tự khởi động cùng máy
pm2 status                     # swinvibes-cms, swinvibes-site: online
```

## 4. Nginx + HTTPS

```bash
sudo cp deploy/nginx/swinvibes.conf /etc/nginx/sites-available/swinvibes.conf
sudo sed -i 's/swinvibes.example.edu.vn/<tên-miền-thật>/g' /etc/nginx/sites-available/swinvibes.conf
sudo ln -s /etc/nginx/sites-available/swinvibes.conf /etc/nginx/sites-enabled/
sudo certbot certonly --nginx -d <tên-miền> -d cms.<tên-miền>
sudo nginx -t && sudo systemctl reload nginx
```

Cấu hình đã được kiểm tra cú pháp bằng `nginx -t` (Nginx 1.30). Bỏ dấu `#` ở `allow/deny` trong khối CMS để chỉ cho mạng trường/VPN truy cập. Nginx chặn `/api/revalidate` từ bên ngoài (CMS gọi site qua `127.0.0.1`).

## 5. Sao lưu tự động

```bash
crontab -e
# 02:00 hằng ngày, giữ 14 bản (BACKUP_KEEP)
0 2 * * * cd /srv/swinvibe/cms && /usr/bin/npm run backup >> /srv/swinvibe/logs/backup.log 2>&1
```

- Bản sao lưu gồm `db.sql.gz`, `uploads.tar.gz`, `snapshot.yaml`, `manifest.json` (checksum + số dòng 12 bảng chính).
- **Nên chép thư mục `backups/` sang nơi khác** (máy chủ khác / lưu trữ của trường) — sao lưu nằm cùng máy không chống được hỏng đĩa.
- Diễn tập khôi phục mỗi tháng: `npm run test:backup` (khôi phục vào database tạm rồi so khớp, không đụng dữ liệu thật).
- Khôi phục thật: dừng CMS (`pm2 stop swinvibes-cms`) → `npm run restore -- <tên-bản> --into-live --yes` → `pm2 start swinvibes-cms`. Thư mục uploads cũ được đổi tên và giữ lại cạnh bên.

## 6. Kiểm tra trước khi mở cho người dùng

```bash
cd /srv/swinvibe/cms && npm run check:prod
```

Script kiểm tra cấu hình (HTTPS, secret đủ dài, không dùng root, 2FA, rate limit, cookie secure, CORS, Directus chỉ nghe localhost, Public không có quyền, không còn user test, đã có bản sao lưu gần đây…) và trả mã lỗi nếu còn mục chưa đạt.

Sau đó:
- Xoá user test nếu đã từng chạy test trên máy này: `npm run test:access -- --remove-users`.
- Đăng nhập tài khoản Admin và Tổng biên tập, bật 2FA (Directus yêu cầu khi `SV_ENFORCE_TFA=true`).

## 7. Cập nhật phiên bản

```bash
cd /srv/swinvibe && npm --prefix cms run backup
git pull
(cd cms && npm ci && npm run schema:apply && npm run setup:schema && npm run setup:access && npm run setup:security)
(cd site && npm ci && npm run build)
pm2 reload deploy/ecosystem.config.cjs
```

## Máy chủ Windows (nếu bắt buộc)

Cùng mô hình: cài Node 24, MySQL 8.4, Nginx cho Windows; PM2 chạy được trên Windows (`npm i -g pm2 pm2-windows-startup && pm2-startup install`); lịch sao lưu bằng Task Scheduler gọi `npm run backup` trong thư mục `cms`. `tar` có sẵn trong Windows 10/11/Server 2019+. Khuyến nghị vẫn là Linux.

## Giới hạn hiện tại

- Chạy **1 tiến trình** Directus (lịch xuất bản và hàng đợi flipbook nằm trong tiến trình). Muốn chạy nhiều máy cần chuyển sang Redis + worker riêng.
- Ảnh/PDF phục vụ qua Node (proxy `/assets` của site, cache trình duyệt 7 ngày). Lưu lượng lớn nên đặt CDN phía trước site.
- Chưa có cảnh báo giám sát (uptime/disk) — nên bật `pm2 install pm2-logrotate` và một dịch vụ kiểm tra uptime cho 2 tên miền.
- Cấu hình PM2/Nginx mới được kiểm tra cú pháp trên máy dev, **chưa chạy thử trên máy chủ thật**.
