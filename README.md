# Triển lãm Khoa học công nghệ và Đổi mới sáng tạo "Made by VNUHCM"

**"Made by VNUHCM" – Science, Technology and Innovation Exhibition**

**v0.5.0 RC · PARTIAL** · [Nghiệm thu và khôi phục](RELEASE.md) · [Nghiên cứu và thiết kế](RESEARCH.md)

[Trang đang hoạt động](https://nshaokiet.github.io/vih-exhibition-booking-demo/dangkythamquan.html) · [Quản trị đang hoạt động](https://nshaokiet.github.io/vih-exhibition-booking-demo/dangkythamquan.html#admin)

Nhánh RC chưa triển khai. Hai tệp HTML trong kho dùng URL Web App hiện hữu. Chỉ dùng tệp VIH-Preview.html được bàn giao riêng để thử thủ công ngoại tuyến. Bản thử xóa dữ liệu khi tải lại.

Trang tĩnh HTML, CSS và JavaScript chạy trên GitHub Pages. Apps Script ghi dữ liệu vào Google Sheets riêng tư và xử lý hàng đợi MailApp. Không thêm dịch vụ trả phí. Hệ thống không tự xóa đơn theo thời gian. Việc lưu trữ còn phụ thuộc quyền truy cập, vòng đời tài khoản, dung lượng và chính sách quản lý dữ liệu của đơn vị.

Chạy kiểm thử từ thư mục gốc bằng Node.js. Các bài kiểm thử dùng dữ liệu tổng hợp trong bộ nhớ.

```sh
node tests/offline.cjs
node tests/regression.cjs
node tests/browser.cjs
```

Bài cuối cần Playwright và Chromium. Có thể đặt biến CHROMIUM_PATH và EVIDENCE_DIR. Hướng dẫn triển khai cũ dành cho các bản trước. Dùng RELEASE.md khi nâng cấp bản này.
