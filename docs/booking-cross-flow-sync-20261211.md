# Đồng bộ vé xe, máy bay và tour — 11/12/2026

## Các điểm đã sửa

Vé xe một chiều dùng API huỷ có token của báo giá đang hiển thị. Máy chủ khoá vé, kiểm tra quyền sở hữu và đối chiếu lại trạng thái/số tiền hoàn; thay đổi trong lúc khách xác nhận buộc tải lại để xem xét. Lặp lại yêu cầu huỷ không tạo khoản hoàn mới. Đánh dấu hoàn tiền ở trang quản trị cũng đối chiếu token gồm số tiền, ngân hàng, tài khoản và chủ tài khoản. Giao diện đã chuyển sang API có kiểm tra; endpoint cũ được giữ để tương thích, vẫn kiểm tra quyền theo quy tắc hiện có.

Vé xe đã nhận một phần tiền qua SePay không còn được huỷ như vé chưa trả tiền với khoản hoàn bằng 0. Áp dụng cho một chiều và đơn khứ hồi: tạm dừng huỷ tự động, hướng dẫn khách hoàn tất thanh toán hoặc liên hệ đối chiếu. Các biên nhận vẫn được giữ; quản trị có danh sách giao dịch thiếu tiền. Đây chưa phải luồng hoàn tiền tự động cho chuyển khoản thiếu.

Khách nhận thêm thông báo giữ ghế, huỷ, hết hạn và thay đổi một lượt xe khứ hồi. Trigger trì hoãn tới cuối giao dịch để lấy trạng thái cuối cùng sau khi ghép đơn hoặc huỷ hai lượt; một đơn khứ hồi chỉ tạo một thông báo huỷ chung với tổng khoản hoàn. Khoản hoàn chờ xử lý được phân biệt với tiền đã hoàn. Thông báo mới có khoá duy nhất chống trùng; không tạo lại sự kiện lịch sử trước khi triển khai. Email giữ chỗ đã lỗi thời và email còn ghi chờ hoàn sau khi hoàn tất được bỏ qua. Vé giả lập chỉ nhận những thông báo mới này trong ứng dụng.

Sau thao tác đặt/thanh toán/huỷ/cập nhật tài khoản hoàn thành công, các nguồn dữ liệu và chuông thông báo được làm mới. Áp dụng cho thư viện vé xe, máy bay Demo, tour và thao tác hoàn tour của quản trị. Tab cùng nguồn gốc nhận tín hiệu BroadcastChannel không chứa mã vé, khách hay dữ liệu thanh toán. Gộp tín hiệu trong 100ms; tab ẩn không tải thêm, khi hiện lại tải trạng thái máy chủ. Khi trình duyệt không hỗ trợ kênh liên lạc, cơ chế focus/online/poll vẫn hoạt động. Không truyền trạng thái đặt chỗ qua trình duyệt để thay thế dữ liệu máy chủ. Thiết bị khác tiếp tục cập nhật theo polling/focus hiện có; đây không phải realtime đẩy giữa hai thiết bị.

Chuông có bộ lọc Vé xe, Máy bay và Tour. Giao diện tiếp tục giữ dữ liệu gần nhất khi lỗi mạng, chặn phản hồi đọc cũ ghi đè trạng thái vừa thay đổi, làm mới QR khi điều kiện thanh toán thay đổi và yêu cầu đăng nhập đúng chủ đơn.

## Kiểm tra

- 64 kiểm tra Node đạt: schema/RLS, ba luồng đặt chỗ/thanh toán/huỷ hoàn, chọn ghế hai lượt, thời gian máy chủ, hàng đợi email và nội dung. Lệnh: `node --test --test-skip-pattern="Demo bus coverage" test/fullSchemaPermissions.test.js test/notificationEmail.test.js test/flightSync.test.js test/tourPayments.test.js test/busJourney.test.js`. Ma trận phủ 4.422 tuyến xe không liên quan thay đổi được bỏ qua.
- Lượt kiểm tra ban đầu: 68 kiểm tra Playwright cho busSync/busRoundtripRefund/flightSync/flightNotifications/tourSync/tourRefundSync/tourNotifications đều đạt ở 375px/1280px.
- Lượt sau thay đổi: 76 kiểm tra Playwright cho busSingleRefund/busBooking/busRoundTrip/busSync/flightNotifications/tourNotifications/tourAtomicCheckout đều đạt ở 375px/1280px; thêm 2 kiểm tra chặn huỷ chuyển khoản thiếu ở hai kích thước đều đạt. Bao gồm chọn ghế/giữ chỗ, mất phản hồi đặt, báo giá thay đổi, tài khoản hoàn thay đổi, thông báo cập nhật ngay và hai tab.
- Máy chủ Supabase liên kết: 22 kiểm tra vé xe một chiều, 25 khứ hồi, 25 tour, 12 máy bay và 13 email máy bay đều đạt. Scripts `audit-bus-server-rollback.sql`, `audit-bus-roundtrip-rollback.sql`, `audit-tour-booking-sync-rollback.sql`, `audit-flight-sync-rollback.sql`, `audit-flight-email-rollback.sql` nằm trong `scripts/`. Các fixture, biên nhận tổng hợp và thông tin xác minh đều `ROLLBACK`; không thực hiện chuyển khoản hay gửi email thật. Trigger trì hoãn được flush trước assertion trong kiểm tra vé xe.
- Build/lint đạt. Còn cảnh báo cũ về regex trong slide báo cáo và kích thước chunk bản đồ/3D.

## Triển khai và giới hạn

Đã triển khai migration `20261212009000`, `20261212010000`, `20261212011000` lên Supabase liên kết. Frontend đã build cục bộ; chưa triển khai lên dịch vụ hosting công khai trong lượt này.

Máy bay vẫn là Demo, không xuất vé hãng và không có chuyển tiền thật. Thanh toán ngân hàng được kiểm tra bằng biên nhận tổng hợp trong giao dịch hoàn tác, chưa kiểm chứng giao dịch tiền thật mới từ ngân hàng trong lượt này. Email thật vẫn chưa bật vì thiếu tên miền/sender xác minh, `RESEND_API_KEY` và `SITE_URL`; thông báo trong ứng dụng vẫn hoạt động. Cấu hình và giới hạn email chi tiết ở [tài liệu email máy bay](flight-demo-email-20261211.md).
