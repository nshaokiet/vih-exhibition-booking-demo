# Đồng bộ lịch tham quan VIH • 0.4.2

Hai trang HTML trỏ tới cùng Web App qua CLOUD_SYNC_API_URL. Không cần thiết lập trên từng trình duyệt. Chỉ dùng đường dẫn HTTPS chính thức của VIH. Khi nhận được mã hồ sơ, khách có thể tra cứu trên máy khác bằng mã và email. Không có email thật được gửi.

## Vận hành

- Mở trang với #admin. Tên đăng nhập là admin. Chủ dự án lấy khóa riêng tại Apps Script → Cài đặt dự án → Thuộc tính tập lệnh → VIH_ADMIN_KEY. Không đưa khóa lên GitHub hoặc gửi vào chat. Phiên sử dụng bộ nhớ của trang và hết hạn sau tối đa một giờ. Tải lại trang cần đăng nhập lại.
- Xem lịch tại trang quản trị. Các thay đổi được lưu vào bảng tính riêng, trong trang Bookings_Readable. Tránh sửa, sắp xếp hay xóa trực tiếp các hàng. Cột ẩn chứa dữ liệu gốc. Chỉ chia sẻ với người được phép xem dữ liệu cá nhân.
- Trang tự kiểm tra mỗi 30 giây khi đang hiển thị và không nhập liệu. Có thể dùng nút Đồng bộ ngay. Nếu máy khác đã cập nhật trước, kiểm tra phiên bản mới rồi thao tác lại. Khi mất mạng trong lúc gửi đơn, thử lại ngay trên cùng trang, giữ nguyên nội dung.
- Trên từng trình duyệt cũ được phép quản lý, có thể vào Cài đặt → Chuyển đơn cũ từ máy này. Chỉ chuyển các hồ sơ chưa trùng ID, mã đăng ký hay mã nguồn. Không xóa dữ liệu gốc. Cấu hình cá nhân, lịch sử cũ và email mô phỏng không được chuyển. Không tự động thu thập dữ liệu của khách đã đăng ký trên máy khác.
- Ban đầu tạo 4 khung giờ mỗi ngày trong 7 ngày kế tiếp. Quản trị viên cần bổ sung khung giờ tiếp theo. Không giới hạn số khách. Hệ thống từ chối giờ đã qua, ngày nghỉ và lịch trùng đoàn nội bộ chưa cho phép dùng chung.
- Bản này dành cho lưu lượng nhỏ. Không có cơ chế chống thư rác nâng cao. Theo dõi hạn mức Apps Script, kiểm tra định kỳ quyền chia sẻ và chính sách lưu trữ dữ liệu của đơn vị.

## Cài mới hoặc cập nhật

Không chạy lại quy trình tạo dự án nếu đã có máy chủ đang hoạt động. Khi cập nhật, dùng đúng dự án và triển khai hiện có để giữ nguyên địa chỉ và dữ liệu.

1. Trong dự án Apps Script riêng của người phụ trách, dùng nội dung backend/Code.gs. Chạy setup một lần. Hàm tự tạo bảng riêng, khóa và thuộc tính VIH_SHEET. Không nhập mật khẩu mặc định.
2. Triển khai ứng dụng web chạy với tư cách chủ sở hữu. Cho phép khách truy cập Web App, giữ bảng tính và mã nguồn Apps Script riêng tư. Không công khai các thuộc tính tập lệnh.
3. Dùng địa chỉ kết thúc bằng /exec trong cả hai trang HTML. Không để thông tin cá nhân, khóa quản trị hay dữ liệu lịch trong kho mã.
4. Kiểm thử với dữ liệu giả trên bản thử. Không nhập dữ liệu thử vào danh sách thật khi chưa có kế hoạch dọn dẹp. Kiểm tra đăng ký, duyệt và tra cứu ở các trình duyệt tách biệt.
