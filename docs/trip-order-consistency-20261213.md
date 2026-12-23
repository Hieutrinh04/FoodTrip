# Đồng bộ đặt chung, thanh toán và huỷ hoàn — 13/12/2026

Đã áp dụng riêng migration `20261213120000_trip_order_consistency.sql` lên Supabase đang liên kết, ghi nhận phiên bản và giữ nguyên cờ bật đặt chung. Không đẩy migration ngoài phạm vi, không đổi cấu hình ngân hàng hay khoá API.

Các lỗi và phần cải tiến:

- Thanh toán vé xe trong đơn chung trước đây cập nhật vé nhưng bỏ qua thông báo mà webhook đặt riêng gửi thủ công. Trigger mới gửi thông báo cho khách và đội vận hành nhà xe đúng lúc vé chuyển sang đã thanh toán qua đơn chung. Gửi lại cùng biên nhận không phát lại thông báo. Luồng vé xe riêng không bị gửi trùng.
- Khi một tour bị từ chối/huỷ, giải phóng các tour chưa thanh toán còn giữ trong đơn chung. Job bảo trì cũng xử lý đơn `needs_changes` cũ còn giữ chỗ, thay vì để chỗ treo. Đơn đã thanh toán không tự huỷ các dịch vụ khác.
- Snapshot đơn chung có token trạng thái và tổng hợp số dịch vụ đã huỷ, tiền chờ hoàn, tiền đã ghi nhận hoàn. Trạng thái hoàn của vé xe được chuẩn hoá như các dịch vụ khác. Các khoản hoàn dịch vụ và tiền dư chưa phân bổ không bị cộng hai lần.
- Huỷ đơn chung có bước xác nhận và kiểm tra lại token dưới khoá dữ liệu. Nếu số tiền/trạng thái đổi sau khi mở màn hình xác nhận, cần xem lại trước khi huỷ. Yêu cầu huỷ gửi lại sau khi đã huỷ vẫn trả đúng đơn cũ.
- Xác nhận hoàn tiền chung lưu token vào nhật ký; gửi lại đúng token, số tiền và mã giao dịch chỉ đọc lại kết quả, không tăng tiền hoàn lần nữa. Việc chuyển tiền hoàn vẫn do bộ phận vận hành thực hiện ngoài hệ thống và ghi nhận mã giao dịch.
- Client áp dụng kết quả mới ngay sau thao tác, bỏ qua phản hồi cũ hơn và chặn phản hồi QR chậm ghi đè trạng thái mới. Không hiện QR khi lần đọc đơn mới nhất lỗi hoặc thời hạn giữ chỗ đã hết. Đồng hồ đếm hạn dựa trên thời gian máy chủ. Có nút tải lại thông tin thanh toán và giới hạn thời gian chờ mạng.
- Trạng thái dịch vụ được hiển thị bằng nhãn dễ đọc. Tiền đã thanh toán được ghi rõ là khoản đã nhận, thay vì tiếp tục gọi là tiền cần chuyển.
- Tài khoản nhận hoàn đang điền được giữ theo phiên/tài khoản. Tải lại trang vẫn tiếp tục được; tài khoản đã lưu trên máy chủ được hiển thị với phần đuôi che số để khách kiểm tra.
- Màn hình vận hành có nút cập nhật đơn chuyến đi và tự đọc lại khi xác nhận hoàn gặp lỗi/mất phản hồi.

Kiểm thử:

- 14 kiểm tra PostgreSQL/PGlite và hiển thị trạng thái đạt. Bao gồm đặt đủ bốn dịch vụ; biên nhận lặp; lỗi giữa quá trình ghi nhận tiền; giá/chỗ đổi phải hoàn tác toàn bộ giữ chỗ mới; thông báo khách/nhà xe đúng một lần; tour bị từ chối giải phóng tour còn lại; dọn đơn lỗi cũ; huỷ với số tiền cũ bị từ chối; xác nhận hoàn gửi lặp không cộng tiền lần nữa.
- Đã gọi các RPC huỷ và xác nhận hoàn gốc của khách sạn, tour, xe khách và máy bay trên dữ liệu thử. Sau khi hoàn từng dịch vụ, tổng đơn cập nhật đúng tiền chờ hoàn/đã hoàn và các ghế được mở lại. Khoản tiền dư của đơn vẫn được theo dõi riêng.
- 12 ca Playwright luồng giỏ/đồng bộ đạt trên 375px và 1280px. Đã chạy lại 6 ca đồng bộ sau bước hoàn thiện callback; ca lưu tài khoản nhận hoàn có kiểm tra tải lại trang giữa lúc đang điền.
- Bộ hồi quy schema/quyền/thanh toán: 48 đạt, 1 bài sinh toàn bộ mạng tuyến Demo không thay đổi bị bỏ qua để giới hạn tải máy kiểm thử.
- Build và lint phần thay đổi đạt. Build vẫn có cảnh báo chunk lớn có sẵn.
- Máy chủ thật: đã kiểm tra migration/trigger/job đang hoạt động, chức năng đặt chung vẫn bật; không phát hiện lệch tổng biên nhận hay phân bổ. RPC huỷ và đầu thanh toán từ chối truy cập không đăng nhập (401).

Không tạo đơn của khách thật hoặc chuyển khoản thật để thử. Máy bay tiếp tục là FoodTrip Air Demo. Các bài tài chính chạy trên cơ sở dữ liệu PostgreSQL/PGlite độc lập; giao diện dùng backend giả lập. Bản sao định nghĩa hàm trước cập nhật và log kiểm tra nằm ở thư mục `backups/` bị Git bỏ qua.
