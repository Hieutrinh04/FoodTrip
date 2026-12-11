# Thông báo trạng thái tour — 11/12/2026

## Hành vi

- Khách nhận thông báo khi gửi yêu cầu, nhà tour xác nhận chỗ, nhận thanh toán đủ, huỷ đơn, bắt đầu chờ hoàn, lưu/thay đổi tài khoản hoàn, hoàn tất hoàn và hoàn thành tour.
- Chủ/quản lý nhà tour nhận thông báo yêu cầu mới, nhận đủ thanh toán, huỷ đơn, chờ hoàn và hoàn tất hoàn. Người hướng dẫn không được nhận thông tin thanh toán của đơn qua các thông báo này.
- Nội dung có tên tour, mã đơn, số tiền liên quan và bước tiếp theo. Đơn chuyển thiếu không được thông báo là đã thanh toán đủ. Khoản hoàn từng phần ghi đúng số thực nhận. Số tài khoản/ngân hàng nhận hoàn không được chèn vào nội dung thông báo.
- Các sự kiện được ghi trong cùng giao dịch với dữ liệu đơn. Chỉ thay đổi trạng thái hoặc thay đổi tài khoản thực sự mới tạo thông báo tương ứng; gửi lại yêu cầu đặt/thanh toán/hoàn không tạo bản sao sự kiện.
- Đường dẫn mới của khách có `tourReservation`, của nhà tour có `operator`, `tab=reservations`, `reservation`. Giao diện đánh dấu và cuộn tới đúng đơn một lần. Nhà tour mở được cả đơn đã huỷ thay vì bị bộ lọc chờ xác nhận che đi. Tải lại nền không liên tục kéo vị trí đọc.
- Chuông cập nhật mỗi 30 giây khi trang đang hiển thị, 10 giây khi bảng thông báo mở; cập nhật ngay khi mở, có mạng trở lại hoặc lấy lại focus. Dữ liệu gần nhất được giữ khi lỗi mạng, lỗi có nút thử lại. Chỉ cập nhật trạng thái đã đọc sau khi máy chủ lưu thành công.
- Bảng chuông có bộ lọc tất cả/tour/chưa đọc và nhãn mốc trạng thái; phạm vi là 30 thông báo gần nhất, không phải tổng lịch sử thông báo. Giao diện điện thoại nằm trong chiều rộng viewport, phần danh sách cuộn theo chiều cao màn hình.

## Kiểm chứng và triển khai

- 42 kiểm tra schema/phân quyền/lịch trình đạt, bổ sung kiểm tra thông báo riêng theo khách/chủ nhà tour, liên kết đúng đơn, không lộ tài khoản ngân hàng, không trùng khi thử lại và không báo thanh toán đủ cho khoản chuyển thiếu.
- 20 kiểm tra Playwright đạt trên 375px và 1280px: thông báo, đọc/ghi lỗi mạng, bộ lọc, liên kết đơn khách/nhà tour, cập nhật hoàn, QR và lịch tự động. Kiểm tra lại nhóm thông báo sau bổ sung nhãn trạng thái.
- 25 kiểm tra đạt qua `scripts/audit-tour-booking-sync-rollback.sql` trên Supabase liên kết. Toàn bộ dữ liệu thử và biên nhận giả được rollback; không giao dịch ngân hàng, không gửi email thử.
- Đối chiếu sau kiểm thử: 2/2 đơn có từ trước giữ nguyên, cả 57 tour có lịch tương lai, không còn biên nhận SQL hoặc giữ chỗ Demo thử nghiệm.
- Lint và production build đạt; còn cảnh báo regex có sẵn trong báo cáo và kích thước chunk build.
- Đã áp dụng migration `20261212001000_tour_status_notifications.sql` trên máy chủ. Giao diện build tại workspace, chưa triển khai lên hosting frontend công khai trong lần này.

Đây là thông báo trong ứng dụng. Cơ chế email hiện có có thể sử dụng cùng nội dung khi được cấu hình; lần này không xác nhận khả năng gửi email/SMS/push ngoài trình duyệt. Xác nhận hoàn tiền vẫn cần quản trị viên thực hiện chuyển khoản và lưu mã giao dịch; thông báo không tự chuyển tiền hoàn.
