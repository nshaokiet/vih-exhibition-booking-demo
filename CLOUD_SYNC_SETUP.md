# Đồng bộ lịch tham quan VIH & Email tự động • 0.4.3

Hai trang HTML trỏ tới cùng Web App qua `CLOUD_SYNC_API_URL`. Không cần thiết lập trên từng trình duyệt. Chỉ dùng đường dẫn HTTPS chính thức của VIH. Khi nhận được mã hồ sơ, khách có thể tra cứu trên máy khác bằng mã và email.

## Thùng rác tự dọn sau 7 ngày

Mỗi hồ sơ và từng khung giờ đã xóa có hạn khôi phục riêng là 168 giờ kể từ lúc xóa. Quy định áp dụng cả với mục đã có trong Thùng rác. Hồ sơ chỉ lưu trữ hoặc hủy không bị xóa. Nhật ký hoạt động, lịch sử và email được giữ riêng.

Sau khi cập nhật `backend/Code.gs`, chạy `installVIHQueue` một lần nếu chưa có trình kích hoạt `processVIHQueue`. Trình kích hoạt này kiểm tra Thùng rác mỗi 30 phút ngay cả khi không ai mở trang. Khi quản trị viên đăng nhập, đồng bộ hoặc lưu, hệ thống cũng dọn các mục hết hạn. Triển khai phiên bản Web App mới với URL hiện tại.

## Email tự động qua Google Apps Script (`MailApp.sendEmail`)

1. **Có đăng ký mới lưu thành công vào Google Sheets** → tự động gửi thông báo tới email quản trị lưu trong Script Property `VIH_ADMIN_NOTIFY_EMAIL` (VD: `nshkiet.vih@vnuhcm.edu.vn`) kèm nút **XEM VÀ PHÊ DUYỆT ĐĂNG KÝ**. Khách **không** nhận email xác nhận trước khi được duyệt.
2. **Quản trị viên phê duyệt (Chờ phê duyệt → Đã xác nhận)** → tự động gửi email xác nhận song ngữ (Tiếng Việt / Tiếng Anh) tới email khách kèm nút **TRA CỨU ĐĂNG KÝ / VIEW BOOKING**.
3. **Chống gửi trùng & Ghi nhật ký:** Mỗi email gắn `dedupKey` trong bảng dữ liệu; bấm Duyệt nhiều lần hoặc tải lại trang không gửi trùng. Hồ sơ lịch nội bộ nhập từ CSV không gửi email tự động. Nếu gửi lỗi hoặc hết hạn mức ngày, dữ liệu đăng ký vẫn được giữ nguyên và Admin có thể bấm **Gửi lại (Retry)** trong mục **Email**.

## Cập nhật dự án Apps Script đang chạy để bật MailApp (1 lần, ~1 phút)

**Không tạo mới triển khai** (giữ nguyên URL `/exec` và `VIH_SHEET` hiện tại):

1. Mở dự án Google Apps Script hiện tại của bạn, cập nhật toàn bộ nội dung `Code.gs` bằng tệp `backend/Code.gs` mới nhất và nhấn **Lưu**.
2. Kiểm tra **Cài đặt dự án → Thuộc tính tập lệnh (Script Properties)**: giữ nguyên `VIH_SHEET` và `VIH_ADMIN_KEY`; bảo đảm có `VIH_ADMIN_NOTIFY_EMAIL = nshkiet.vih@vnuhcm.edu.vn` và `VIH_PUBLIC_SITE_URL = https://nshaokiet.github.io/vih-exhibition-booking-demo/`.
3. Trong trình chỉnh sửa Apps Script, chọn hàm **`authorizeEmailNotifications`** và nhấn **Chạy (Run)** → chấp thuận quyền **Gửi email thay mặt bạn (`MailApp`)** khi Google hỏi.
4. Vào **Triển khai (Deploy) → Quản lý các bản triển khai (Manage deployments)** → bấm biểu tượng cây bút (Chỉnh sửa) trên bản Web App hiện tại → chọn **Phiên bản mới (New version)** → nhấn **Triển khai (Deploy)** để cập nhật trực tiếp lên đúng URL `/exec` hiện có.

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
