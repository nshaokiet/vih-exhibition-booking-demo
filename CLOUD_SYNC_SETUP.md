# Hướng dẫn Kích hoạt Đồng bộ Dữ liệu Giữa Các Thiết bị (Miễn phí — Google Sheets + Apps Script)

Để mọi khách đăng ký từ điện thoại/máy tính khác nhau và quản trị viên VIH dùng chung **một cơ sở dữ liệu duy nhất** (miễn phí 0 đồng, dữ liệu nằm trong Google Sheet riêng tư của VIH), hãy làm đúng 5 bước sau (~3 phút):

## Bước 1: Tạo Google Sheet riêng tư
1. Mở Google Drive bằng tài khoản Google của VIH / quản trị viên.
2. Tạo một bảng tính Google Sheets mới (ví dụ: `VIH_Exhibition_Booking_DB`).
3. **Giữ chế độ Riêng tư (Restricted)** — không cần chia sẻ công khai tệp này.

## Bước 2: Dán mã Backend (`Code.gs`)
1. Trong Google Sheet vừa tạo, chọn **Tiện ích mở rộng → Apps Script** (`Extensions → Apps Script`).
2. Xóa đoạn code mặc định trong `Code.gs`, dán toàn bộ nội dung tệp [`backend/Code.gs`](backend/Code.gs) vào và nhấn **Lưu (Ctrl+S)**.

## Bước 3: (Khuyến nghị) Đặt mật khẩu quản trị riêng
1. Trong Apps Script, mở **Cài đặt dự án (Project Settings)** → kéo xuống **Thuộc tính tập lệnh (Script Properties)** → chọn **Thêm thuộc tính**.
2. Thêm 2 khóa:
   - `ADMIN_USER`: tên tài khoản quản trị mong muốn (mặc định nếu chưa đặt là `admin`).
   - `ADMIN_PASS`: mật khẩu bảo mật mạnh (mặc định nếu chưa đặt là `123456`).

## Bước 4: Triển khai Web App (HTTPS)
1. Nhấn **Triển khai (Deploy) → Tùy chọn triển khai mới (New deployment)**.
2. Chọn loại: **Ứng dụng web (Web app)**.
   - **Thực thi dưới dạng (Execute as):** Tôi (`Me`).
   - **Người có quyền truy cập (Who has access):** Bất kỳ ai (`Anyone`) *(chỉ mở API nhận đăng ký công khai và trả lịch trống đã ẩn dữ liệu nội bộ; mọi thao tác quản trị đều phải xác thực mật khẩu + token ký HMAC)*.
3. Nhấn **Triển khai (Deploy)** → cấp quyền cho tài khoản Google → sao chép **URL Ứng dụng web** (dạng `https://script.google.com/macros/s/.../exec`).

## Bước 5: Gắn URL vào Website
Bạn có 2 cách:
- **Cách 1 (Khuyên dùng — áp dụng tự động cho MỌI điện thoại và máy tính):** Mở `index.html` (và `dangkythamquan.html`), dán URL vừa sao chép vào dòng `const CLOUD_SYNC_API_URL = "";` → push lên GitHub Pages (hoặc gửi URL đó cho trợ lý để gắn giúp và đẩy lên ngay).
- **Cách 2 (Kiểm thử nhanh trên trình duyệt hiện tại):** Vào trang Quản trị (`#admin`) → **Cài đặt** → dán URL vào mục **Đồng bộ dữ liệu đám mây** → nhấn **Lưu & Đồng bộ ngay**.

Khi kết nối thành công:
- Dữ liệu đăng ký trên điện thoại khách sẽ lưu ngay vào tab `Bookings_Readable` trong Google Sheet riêng tư.
- Quản trị viên mở `#admin` trên bất kỳ máy nào sẽ thấy ngay đơn đăng ký mới; khi phê duyệt/từ chối/đổi lịch, khách tra cứu bằng mã đăng ký từ thiết bị khác sẽ thấy trạng thái cập nhật ngay lập tức.
