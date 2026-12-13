# VIH · Nghiệm thu v0.5.0 RC · 13/12/2026

**PARTIAL** — Đã chạy bộ kiểm thử ngoại tuyến. Chờ phê duyệt triển khai và kiểm chứng dịch vụ thật. Không ghi dữ liệu thật, không chạy setup(), không tạo bảng tính, không gửi mail thật, không sửa ThongBaoVIH.gs. Chi phí dịch vụ bổ sung 0 đồng.

## Phạm vi và bằng chứng

Mốc ổn định [db47511](https://github.com/nshaokiet/vih-exhibition-booking-demo/commit/db47511609f8105bbb82841107a0990d0cebd474). [So sánh toàn bộ nhánh release/vih-050-rc](https://github.com/nshaokiet/vih-exhibition-booking-demo/compare/db47511...release/vih-050-rc). Các commit GitHub gồm 929ee27 (ảnh), ccd886b (Apps Script), 487de03 (kiểm thử) và commit giao diện kèm tài liệu này. Giai đoạn hàng đợi được phát triển và kiểm tra riêng trước giao diện. Tệp HTML có cùng SHA-256 `f4f8981626294cd85360fc31768556fe28c521ff5551274ad7157f137cedb235`.

Node 24.24.0, Playwright 1.62.1 và Chromium 131.0.6778.0. Chạy từ gốc kho theo README. Trong báo cáo này **PASS** chỉ áp dụng cho môi trường và phép thử nêu tại mỗi hàng. **BLOCKED** là chưa chạy hoặc chưa đủ bằng chứng. **FAIL** là đã chạy và sai kết quả. Không có FAIL còn mở trong các bài đã chạy.

- O — tests/offline.cjs chạy mã thực trong bộ nhớ với ba máy khách mô phỏng, giả lập mất phản hồi, CacheService, MailApp, Sheet, khóa và trigger.
- R — tests/regression.cjs kiểm thử biên thời gian, truy cập, tính toàn vẹn, hàng đợi và chuyển cấu hình.
- B — tests/browser.cjs chạy HTML và Apps Script của nhánh RC. Playwright chặn toàn bộ yêu cầu, trả dữ liệu từ tệp và mô hình Sheet cục bộ. Hai ngữ cảnh trình duyệt độc lập, một trang quản trị. Không sử dụng URL thật để gửi dữ liệu.
- V — kiểm tra mã, đối chiếu ảnh, xem ảnh chụp thực tế. Gói bằng chứng kèm nhật ký và ảnh, gồm 1440 × 960 và 390 × 844. Trang xem thử độc lập đã mở bằng file, kiểm tra ảnh, đăng ký, tra cứu và quản trị không có kết nối ngoài.

## A · Hàng đợi email

| Hạng mục | Kết quả | Bằng chứng |
|---|---|---|
| Đăng ký khi quota bằng 0 | PASS | O trả mã và ghi đơn |
| Duyệt khi quota bằng 0 | PASS | O lưu trạng thái và thư thứ hai |
| Thư chờ tồn tại sau khi đọc lại | PASS | O đọc lại hai bản ghi từ Sheet giả lập |
| Hạn mức phục hồi và tự xử lý | PASS | O gọi hàm worker sau khi đổi quota |
| Ưu tiên khách | PASS | O còn một lượt, khách nhận trước |
| Không gửi trùng | PASS | O và R thử gửi lại, lưu lặp, mất phản hồi, khóa bận, gián đoạn lúc gửi |
| Một trigger mỗi 30 phút | PASS | O gọi cài hai lần, chỉ tạo một trigger processVIHQueue |
| Hủy hoặc đổi giờ không gửi xác nhận cũ | PASS | O hủy, R đổi lịch sau duyệt |
| Hai luồng MailApp cũ | PASS | O kiểm tra mẫu VI và EN, chỉ báo khách sau duyệt, bỏ qua lịch nhập |
| Thử lại có phân quyền, dừng khi không rõ kết quả | PASS | O và R giới hạn ba lần chuẩn bị, không tự gửi lại uncertain |
| Trigger, quota, giao thư trên tài khoản thật cho RC | BLOCKED | Chưa triển khai hoặc xin quyền mới. Không lặp thử thư thật |

## B và C · Giao diện, tài sản

| Hạng mục | Kết quả | Bằng chứng |
|---|---|---|
| Tên VI và viết hoa chính xác | PASS | B so khớp h1, title và cài đặt. V xem metadata và mẫu thư |
| Tên EN chính xác | PASS | B đối chiếu title sau chuyển ngôn ngữ, V xem h1 |
| Logo VIH | PASS | B đường dẫn gốc, V Git không có thay đổi PNG |
| Phân cấp chữ, màu, ảnh và nút theo thiết kế | PASS | V xem ảnh máy tính và điện thoại, xem RESEARCH.md |
| Bố cục đáp ứng | PASS | B kiểm tra tràn ngang tại 320, 390, 768, 1024, 1440 px |
| Điều hướng và nút chính | PASS | B kiểm tra 5 liên kết VI và EN, menu di động, hai CTA, tra cứu, đặt lại, quản trị |
| Tải ảnh ưu tiên và trì hoãn | PASS | V ảnh lễ ưu tiên, 9 WebP còn lại tải lười, tổng 10 ảnh khoảng 1,4 MiB. B giải mã được tất cả |
| Hiệu năng mạng thật, Safari và thiết bị vật lý | BLOCKED | Chưa đo tốc độ mạng trên RC đã phát hành |
| Lỗi JavaScript nghiêm trọng | PASS | B không ghi nhận pageerror hoặc yêu cầu đến miền ngoài dự kiến |
| Ảnh 10 làm nền thị giác đầu trang | PASS | B và V đúng ảnh lễ, giữ đủ người. Tiêu đề đặt trên vùng trắng ngay phía trên |
| Sáu ảnh trưng bày | PASS | B đếm 6, mở rộng và đóng |
| Hai ảnh làm việc | PASS | B đếm 2, V kiểm tra tỷ lệ 4:3 và 3:4 |
| Sơ đồ gốc, đúng 20 điểm | PASS | B 2048 × 1536 và 20 dòng, V đối chiếu nhãn với ảnh gốc |
| Mở toàn màn hình, zoom, đóng | PASS | B kiểm tra hộp thoại, phóng lớn, vùng cuộn, Escape. Có hỗ trợ kéo và cuộn cảm ứng |
| Không dùng ảnh thay thế | PASS | V 10 WebP nguyên bản, không sửa hoặc tạo ảnh |

## D và E · Lịch và đăng ký

| Hạng mục | Kết quả | Bằng chứng |
|---|---|---|
| Bảy ngày kể cả cuối tuần | PASS | R đủ bảy ngày liên tiếp, không loại ngày lễ tự động |
| 24 giờ mỗi ngày, 168 mỗi tuần, mỗi lượt 60 phút | PASS | R kiểm từng mốc bằng UTC+7, B trình duyệt ở múi giờ New York |
| 23 giờ sang 0 giờ hôm sau | PASS | R xét đổi năm, ngày nhuận, endDate của đơn và khoảng giờ, bảng, thư. B xem ký hiệu (+1) |
| Chặn giờ đã qua | PASS | R máy chủ từ chối ngày cũ |
| Đóng theo giờ và ngày | PASS | B đóng, mở lại một giờ. R máy chủ từ chối ngày và giờ đóng |
| Lịch cũ giữ nguyên | PASS | R so sánh lịch 90 phút, thêm đơn không sửa lịch cũ |
| Không giới hạn khách hoặc số đoàn theo khung giờ | PASS | R hai đoàn một triệu người cùng giờ đã có lịch nhập. B cá nhân và đoàn cùng giờ. V không có thanh hoặc cấu hình sức chứa |
| Đơn trước không khóa lịch | PASS | B và R tạo đơn kế tiếp, không sinh thêm hàng khung giờ |
| Cá nhân và đoàn | PASS | B cá nhân EN, đoàn VI, trường điều kiện |
| Tối đa ba bước | PASS | B lịch, thông tin, kiểm tra. Biên nhận chỉ xuất hiện sau khi lưu |
| Quay lại giữ dữ liệu | PASS | B kiểm tra email và giờ sau hai lần quay lại |
| Trường bắt buộc và dữ liệu sai | PASS | B thử bỏ trống. R từ chối số 0 và nhiều địa chỉ nhận |
| Chống gửi trùng | PASS | B gửi hai lần liên tiếp, O thử lại cùng nonce sau mất phản hồi |
| Ghi và đọc lại lớp lưu trữ | PASS | O, R và B dùng mô hình Sheet trong bộ nhớ |
| Ghi Google Sheets thật với RC | BLOCKED | Cần phê duyệt triển khai, chưa thực hiện |
| Mã tham chiếu, trạng thái chờ duyệt, tra cứu | PASS | B mã trả về trùng bản ghi, tra lại sau duyệt. O email sai không có kết quả |
| Không báo thành công khi mất kết nối | PASS | B chặn POST đầu, chưa có biên nhận hoặc bản ghi. O mất phản hồi sau lưu |

## F và G · Quản trị, bảo mật, ngôn ngữ

| Hạng mục | Kết quả | Bằng chứng |
|---|---|---|
| Đăng nhập, đăng xuất | PASS | O từ chối sai khóa, B đăng nhập bằng khóa ngẫu nhiên, O xóa trạng thái phiên |
| Duyệt, từ chối, đổi lịch, lịch sử | PASS | B thao tác trên giao diện, đọc lại lịch sử và giờ mới |
| Hủy, tránh gửi thư cũ | PASS | O hủy sau duyệt khi hết quota |
| Lưu trữ và khôi phục thủ công từng hồ sơ | BLOCKED | Giữ hành vi sẵn có, chưa chạy riêng thao tác lưu trữ |
| Lịch tháng, tuần, ngày, sắp tới và lịch sử | PASS | B chuyển đủ 5 chế độ |
| Nhập, xuất CSV | PASS | B nhập biểu mẫu 13 cột có nhiều khoảng giờ, xuất được dòng đã bảo vệ công thức |
| Thông tin nhân sự, PIC và thuyết minh viên | PASS | B đọc lại hai dòng có PIC và người hướng dẫn, R đối chiếu bản ghi cũ |
| Dashboard email | PASS | B xem nhật ký và quota, O và R kiểm tra trạng thái, thử lại |
| Không chạm dữ liệu sản xuất | PASS | V không triển khai, B chặn mạng, không tạo hoặc xóa đơn thật |
| Đối chiếu từng bản ghi thật trước và sau nâng cấp | BLOCKED | Chưa có lần nâng cấp thật |
| Đồng bộ giữa các ngữ cảnh | PASS | B tạo ở di động, đổi giờ và duyệt ở quản trị, tra lại đúng giờ mới. O kiểm tra xung đột phiên bản |
| Đồng bộ trên hai thiết bị thật sau phát hành | BLOCKED | Chờ phê duyệt |
| Từ chối truy cập trái phép | PASS | R token giả cho admin, save, logout và retry_email. O tra sai email. R dữ liệu lịch và biên nhận không có thông tin riêng đã kiểm tra |
| Dữ liệu nhạy cảm và chèn nội dung | PASS | V xem danh sách thay đổi. R kiểm tra khóa và ID bảng không nhúng trong HTML, escape công thức và HTML thư. B không tạo thẻ ảnh từ ghi chú |
| Điều hướng, tiêu đề, chọn ngày giờ và trạng thái VI/EN | PASS | B kiểm hai ngôn ngữ. V xem ảnh và chuỗi hiển thị |
| Biểu mẫu và thông báo lỗi VI/EN | PASS | B thử để trống cả hai luồng. V kiểm tra thông báo lỗi chính |
| Thư khách VI/EN và thông báo nội bộ VI | PASS | O kiểm tra tiêu đề, nội dung và liên kết trong thư mô phỏng |
| Tám tab quản trị VI/EN | PASS | O và B mở các tab, B kiểm tra nhãn bị thiếu |
| Chú giải sơ đồ | PASS | V bản gốc tiếng Việt, 20 cặp nhãn tách riêng, B mở ở cả hai ngôn ngữ |
| Kiểm tra mọi chuỗi hiếm, thông báo hệ thống, công cụ đọc màn hình và thao tác kéo trên máy thật | BLOCKED | Chưa xác minh toàn diện |

## Phạm vi vận hành và hạn chế

Khách chọn giờ để đề nghị tham quan toàn tuyến được bố trí trong tòa nhà. Sơ đồ chỉ bao quát khu triển lãm. VIH vẫn duyệt thủ công. Lịch mở cho yêu cầu mọi giờ không cam kết có nhân sự trực. Các khung giờ được dựng theo ngày, thống kê số giờ mở tính bảy ngày kể từ hôm nay. Chỉ lưu ngoại lệ đóng/mở và lịch hiện có. Số lượng khách phải là số nguyên dương biểu diễn chính xác trong JavaScript, không có hạn mức phục vụ.

Lệnh ghi dùng khóa cấp script và đối chiếu revision. Worker giữ khóa trong lúc gửi để ngăn gửi trùng. Mỗi lần chạy tự động xử lý tối đa 5 thư, ưu tiên khách. Gửi thủ công cũng xét thứ tự ưu tiên. Khi Sheets hoặc MailApp phản hồi chậm có thể cần tải lại. Bảo vệ tần suất dựa trên CacheService, có thể bị xóa sớm. Không cam kết chặn mọi thư rác, giao thư đúng một lần hoặc thời điểm quota hồi phục. Đơn ở trình duyệt khác hoặc được nhập lại với mã yêu cầu khác được coi là yêu cầu mới. Hệ thống đọc và ghi cả bảng khi cập nhật dữ liệu, cần theo dõi dung lượng và thời gian thực thi khi số đơn tăng. Thư xác nhận cũ thiếu thông tin phiên bản cần đối chiếu thủ công. Giữ nguyên quy tắc chỉ gửi thư cho khách khi đơn trực tuyến chuyển từ chờ duyệt sang đã duyệt.

## Chỉ thực hiện sau khi chủ dự án đồng ý

1. Đối chiếu lại main, bản Apps Script đang triển khai và các thay đổi chưa phát hành. Ghi nhận phiên bản triển khai cũ. Sao lưu riêng tư dữ liệu và cấu hình hiện có theo quy trình của đơn vị, không đưa lên Git và không tạo bảng tính mới.
2. Kiểm tra Script Properties hiện hữu gồm VIH_SHEET, VIH_ADMIN_KEY, VIH_ADMIN_NOTIFY_EMAIL và VIH_PUBLIC_SITE_URL. Đảm bảo địa chỉ nhận thông báo chính xác. Không công bố giá trị. Giữ nguyên tệp ThongBaoVIH.gs và quyền riêng tư của bảng.
3. Đối chiếu các thư failed_quota cũ trước khi bật worker. Cập nhật Code.gs trong đúng dự án. Chủ sở hữu cấp quyền quản lý trình kích hoạt nếu Google yêu cầu, giữ quyền Sheets và gửi thư hiện tại. Chạy migrateVIHTitle một lần để cập nhật ô metadata I1 gồm tên, thời lượng và revision, giữ các cấu hình khác. Không chạy setup().
4. Cập nhật phiên bản của bản triển khai Web App hiện có, giữ URL và quyền truy cập cũ. Phát hành đồng bộ hai HTML và assets từ nhánh đã duyệt qua main. Yêu cầu tải lại tab cũ vì ID giờ đã thay đổi. Không dùng trang RC trong kho để tạo đơn thử trên hệ thống thật.
5. Chạy installVIHQueue từ một tài khoản chủ sở hữu duy nhất. Kiểm tra có đúng một trigger processVIHQueue mỗi 30 phút và không có trigger mới trên notifyVIH. Theo dõi lần thực thi, quota, số lượng bản ghi, tra cứu hợp lệ và đồng bộ thiết bị. Chỉ kiểm tra gửi thật khi có nhu cầu vận hành đã được duyệt.

## Khôi phục

Nếu phát hiện bất thường, tạm dừng phát hành và gỡ riêng trigger processVIHQueue vừa cài. Đối chiếu hàng đợi, hộp thư đã gửi và các trạng thái sending hoặc uncertain trước khi xử lý thủ công. Ưu tiên khôi phục đồng thời giao diện và Web App về phiên bản trước. Hoàn tác riêng commit phát hành trên main, giữ các thay đổi không liên quan. Chọn phiên bản cũ trong đúng deployment, không tạo URL mới. Không phục hồi đè toàn bộ bảng hoặc xóa các đơn mới. Nếu đã có đơn dùng ID hr_, giữ dữ liệu ngày giờ gốc và kiểm tra tương thích quản trị trước khi mở lại. Chỉ khôi phục các trường metadata cần thiết từ bản sao lưu, tăng revision dưới khóa. Kiểm tra lại truy cập, lịch, tra cứu, số đơn và email.

## Danh sách thay đổi chính xác

- README.md
- RELEASE.md
- RESEARCH.md
- assets/exhibition-demo.webp
- assets/exhibition-entrance.webp
- assets/exhibition-guided.webp
- assets/exhibition-panorama.webp
- assets/exhibition-robot.webp
- assets/exhibition-technology.webp
- assets/floorplan-exhibition.webp
- assets/hero-ceremony.webp
- assets/workspace-lounge.webp
- assets/workspace-office.webp
- backend/Code.gs
- dangkythamquan.html
- index.html
- tests/browser.cjs
- tests/offline.cjs
- tests/regression.cjs
