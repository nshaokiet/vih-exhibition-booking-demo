# VIH Exhibition Booking System

Cổng đăng ký tham quan song ngữ và trang quản trị của Trung tâm Đổi mới sáng tạo ĐHQG-HCM.

[Đăng ký tham quan](https://nshaokiet.github.io/vih-exhibition-booking-demo/dangkythamquan.html) · [Quản trị](https://nshaokiet.github.io/vih-exhibition-booking-demo/index.html#admin) · [Hướng dẫn đồng bộ](CLOUD_SYNC_SETUP.md)

Bản 0.4.2 dùng Google Apps Script và Google Sheets riêng tư. Khách tra cứu bằng mã hồ sơ và email. Email trong giao diện chỉ là bản xem trước. Không tải dữ liệu khách hay khóa quản trị lên kho mã. MIGRATION_PLAN.md mô tả kế hoạch cũ của phiên bản demo.

Chạy kiểm thử ngoại tuyến bằng Node.js 22 trở lên với `node tests/offline.cjs`. Dữ liệu mô phỏng nằm trong bộ nhớ, không truy cập tài khoản Google.
