# Hướng dẫn biên tập SWIN VIBES

Dành cho Tổng biên tập, Biên tập viên, Cộng tác viên và Thiết kế. Hệ thống gồm **CMS** (nơi làm báo, chỉ nhân sự đăng nhập) và **site người đọc** (công khai, đọc tự do).

## Ai làm được gì

| Vai trò | Việc chính |
|---|---|
| **Tổng biên tập** | Duyệt / yêu cầu sửa / xuất bản bài; chuyển số sang Sẵn sàng và Xuất bản; thấy mọi thứ |
| **Biên tập viên** | Viết và sửa mọi bài chưa duyệt; gửi duyệt; sắp xếp trang trong số đang làm |
| **Cộng tác viên** | Chỉ thấy và sửa **bài của mình** khi còn Nháp / Yêu cầu sửa; gửi duyệt |
| **Thiết kế / Media** | Ảnh bìa, PDF, ảnh minh hoạ, chú thích ảnh; tạo lại bản lật trang |

Bài đã **Đã duyệt** bị khoá — muốn sửa, Tổng biên tập chuyển lại về Chờ duyệt / Nháp.

## 1. Đăng nhập

![Đăng nhập](images/01-dang-nhap.jpg)

- Vào địa chỉ CMS do quản trị cung cấp, đăng nhập bằng email trường.
- **Mật khẩu ≥ 12 ký tự**, có cả chữ và số/ký hiệu.
- Sai mật khẩu **quá 5 lần**, tài khoản bị **khoá** — liên hệ quản trị để mở.
- Tổng biên tập và Quản trị **bắt buộc bật xác thực 2 lớp (2FA)** bằng ứng dụng Google Authenticator / Microsoft Authenticator khi được yêu cầu.

## 2. Tạo số báo mới

1. **Nội dung → Số báo → +**. Điền *Số* (vd. 2), *Nhãn tháng* (vd. DECEMBER 2026), *Tiêu đề bìa*, *Khẩu hiệu*, *Chủ đề trên bìa*. Đường dẫn được tạo tự động.
2. **Ảnh bìa**: tải ảnh lên và **điền Mô tả (alt)** — bắt buộc để được xuất bản.
3. **File PDF**: tải bản PDF hoàn chỉnh của số. Hệ thống tự tạo **bản lật trang** (16 trang mất khoảng 20 giây) — xem *Trạng thái flipbook* chuyển sang *Hoàn tất*.

![Bản lật trang trong CMS](images/05-ban-lat-trang-cms.jpg)

- Nếu thay PDF hoặc ảnh trang bị lỗi: bật **Tạo lại ảnh trang** rồi Lưu.
- Ảnh tối đa **10 MB**, PDF tối đa **50 MB**; chỉ nhận JPG, PNG, WebP, PDF (không nhận SVG). File khai sai loại sẽ bị xoá tự động.

## 3. Dựng số báo (bảng trang)

Mở module **Dựng số báo** (biểu tượng lưới ở thanh bên trái) và chọn số.

![Dựng số báo](images/02-dung-so-bao.jpg)

- Mỗi ô là một trang; ảnh thu nhỏ lấy từ PDF. Thẻ bài có màu theo trạng thái (Nháp xám, Chờ duyệt cam, Yêu cầu sửa đỏ, Đã duyệt xanh lá).
- **Kéo thẻ** sang ô khác để đổi trang; thả vào ô đã có bài thì hai bài **đổi chỗ**. Không dùng chuột: chọn số trang trong ô *Trang* trên thẻ.
- **Nhập từ PDF**: tạo sẵn bài **nháp** cho các trang còn trống từ chính PDF (tiêu đề, kicker, sapo, hai cột, hộp trích, ảnh). Trang đã có bài được giữ nguyên. Sau khi nhập **luôn rà lại** chữ và mô tả ảnh.
- **Kiểm tra**: liệt kê lỗi cần sửa trước khi xuất bản (trang trống, bài chưa duyệt, ảnh thiếu mô tả, liên kết sai…) và cảnh báo (thiếu kicker/sapo).
- **Xem trước**: mở bản xem trước cả số.

## 4. Viết và sửa bài

![Soạn bài](images/03-soan-bai.jpg)

- **Phần đầu bài**: Chuyên mục (chân trang), Dòng giới thiệu (kicker, chữ đỏ in hoa), Tiêu đề, Sapo, Ảnh chính + chú thích; chọn **Bố cục** và **Tông nền** cho giống bản in.
- **Nội dung**: thêm các **khối** — Hai cột, Đoạn có tiêu đề phụ, Ảnh, Bộ ảnh, Hộp nhấn, Câu trích nổi bật, Danh sách, Sự kiện, Nhúng video, Khối liên hệ. Kéo để sắp thứ tự.
- **Ảnh**: mọi ảnh cần **Mô tả (alt)** — viết ngắn gọn ảnh thể hiện gì (vd. "Tân cử nhân Cohort 5 tung mũ tại lễ tốt nghiệp TP.HCM"), không viết "ảnh 1".
- **Liên kết** chỉ dùng `https://…`, `/đường-dẫn`, `mailto:`; liên kết lạ sẽ bị chặn khi kiểm tra.

### Xem trước trực tiếp

Bấm biểu tượng **con mắt** ở góc trên để mở xem trước theo đúng giao diện tạp chí; xem trước cập nhật sau khi **Lưu**.

![Xem trước trực tiếp](images/04-xem-truoc.jpg)

## 5. Quy trình duyệt

```
Nháp ──Gửi duyệt──> Chờ duyệt ──Duyệt──> Đã duyệt ──Xuất bản──> Đã xuất bản ──> Lưu trữ
  ▲                     │
  └────Yêu cầu sửa──────┘  (bắt buộc ghi "Ghi chú duyệt bài")
```

- Người viết đổi **Trạng thái** sang *Chờ duyệt* → Tổng biên tập nhận **thông báo** (chuông góc dưới trái).
- Tổng biên tập *Duyệt* hoặc *Yêu cầu sửa* (kèm ghi chú) → tác giả nhận thông báo.
- **Hẹn giờ**: để bài *Đã duyệt* và điền *Ngày xuất bản* trong tương lai — hệ thống tự xuất bản đúng giờ.

## 6. Xuất bản số

1. Trong **Dựng số báo**, bấm **Kiểm tra** → sửa hết lỗi (đỏ).
2. Bấm **Chuyển sang Sẵn sàng** (chỉ Tổng biên tập). Hệ thống chặn nếu còn lỗi và liệt kê lý do.
3. Bấm **Xuất bản số** → mọi bài *Đã duyệt* trong số được xuất bản cùng lúc; site cập nhật sau vài giây.

## 7. Thư viện file

![Thư viện file](images/06-thu-vien-file.jpg)

- File được xếp tự động vào `Số báo / Số NN – THÁNG / {Ảnh, PDF, Trang flipbook}`.
- Dùng bookmark **"Ảnh thiếu mô tả (alt)"** để tìm ảnh cần bổ sung mô tả.
- Không xoá file đang được bài/số sử dụng.

## 8. Trên site người đọc

![Site — trang chủ](images/07-site-trang-chu.jpg)

- Trang chủ hiển thị **số mới nhất**: nút *Đọc số này*, *Đọc bản lật trang*, *Tải PDF*. Không cần đăng nhập hay nhập mã.
- Bản lật trang: lật bằng chuột, phím ← →, hoặc chọn trang; đường dẫn `#page=5` mở thẳng trang 5.

![Site — bản lật trang](images/08-site-ban-lat-trang.jpg)

## Lỗi thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| "Chỉ Tổng biên tập được chuyển sang …" | Vai trò của bạn không được duyệt/xuất bản — gửi duyệt cho Tổng biên tập |
| "Không thể chuyển từ … sang …" | Đi đúng thứ tự quy trình ở mục 5 |
| "Cần nhập Ghi chú duyệt bài khi yêu cầu sửa" | Điền ô *Ghi chú duyệt bài* rồi lưu lại |
| "Số báo chưa đạt kiểm tra trước xuất bản" | Bấm **Kiểm tra** trong Dựng số báo, sửa từng lỗi được liệt kê |
| "Số báo còn N bài. Hãy gỡ hoặc chuyển bài…" | Muốn xoá số phải chuyển/xoá các bài trong số trước |
| Không sửa được bài / khối nội dung | Bài đã duyệt (khoá) hoặc không phải bài của bạn |
| Trạng thái flipbook *Lỗi* | PDF hỏng — xuất lại PDF rồi tải lên; bản lật trang cũ vẫn được giữ |
| Ảnh vừa tải lên biến mất | Ảnh > 10 MB hoặc file không đúng định dạng — nén/xuất lại ảnh |
| Tài khoản bị khoá | Sai mật khẩu quá 5 lần — liên hệ quản trị |
