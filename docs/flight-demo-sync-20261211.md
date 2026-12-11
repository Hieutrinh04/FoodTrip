# Đồng bộ luồng vé máy bay Demo — 11/12/2026

## Thay đổi

- Khi phản hồi đặt vé và bước tìm lại đơn cùng lỗi mạng, giữ nguyên payload/khoá yêu cầu và khoá chỉnh sửa. Nút kiểm tra lại dùng đúng yêu cầu cũ, kể cả ghế của đơn đã hiện là bị chiếm. Không tạo khoá mới để giữ thêm ghế trong lúc kết quả chưa rõ. Payload chỉ nằm trong bộ nhớ của trang; không ghi tên/số điện thoại vào bộ nhớ tìm kiếm. Đổi tài khoản sẽ tạo lại màn hình tìm vé, tránh giữ dữ liệu nhập của tài khoản trước.
- Vé trả `server_now` và `state_token`; đếm ngược dựa trên giờ máy chủ tại lần đọc và thời gian trôi qua trên trang. Máy tính/điện thoại lệch giờ không làm vé hết hạn sớm ngay khi tải.
- Đồng hồ tiếp tục chạy sau xác nhận để nút huỷ biến mất khi đã khởi hành. Nếu đọc vé lỗi, giữ nội dung gần nhất nhưng khoá thao tác thanh toán/huỷ đến khi tải lại thành công.
- Xác nhận thanh toán kiểm tra lại hạn giữ chỗ sau khi khoá bản ghi bằng `clock_timestamp`, không chỉ giờ bắt đầu giao dịch. Đơn đã hết hạn được trả về trạng thái hết hạn và giải phóng ghế; trả lời xác nhận đến muộn không làm sống lại vé đã huỷ.
- `flight_demo_cancel_checked` so sánh token trạng thái đã xem với dữ liệu sau khoá. Nếu thiết bị khác vừa xác nhận thanh toán, yêu cầu huỷ từ trạng thái chưa trả tiền bị từ chối để tải lại và xem khoản hoàn mới. Hộp xác nhận cũng đóng khi trạng thái thay đổi. Gửi lại huỷ giữ nguyên số tiền và thời điểm hoàn ban đầu.
- Lịch sử hiển thị tuyến, ngày và ghế của cả hai lượt, cùng số tiền hoàn. Lỗi đọc giữ danh sách gần nhất; quay lại trang/có mạng sẽ tải lại như màn hình vé và sơ đồ ghế.

Đồng bộ dùng polling khi đang hiển thị và refresh khi focus/online: vé đang giữ 4 giây, vé đã xác nhận/lịch sử 10 giây, sơ đồ ghế 5 giây. Không phải WebSocket tức thời. Đây vẫn là thanh toán và hoàn tiền Demo, không giao dịch ngân hàng.

## Kiểm chứng

- 39 kiểm tra schema/phân quyền đạt; thêm tình huống thanh toán lặp, xác nhận sau huỷ, huỷ với token cũ, hoàn lặp và hết hạn trong một giao dịch SQL đã bắt đầu từ trước.
- Hai kiểm tra đồng hồ riêng đạt cho máy nhanh/chậm một giờ và dữ liệu cũ chưa có giờ máy chủ.
- 18 kiểm tra Playwright đạt trên 375px/1280px: giữ ghế hai lượt, đổi trạng thái, lỗi mạng, giữ nguyên yêu cầu khi mất phản hồi/tìm lại lỗi, huỷ trên dữ liệu mới, hết giờ bay và lịch sử hoàn tiền.
- `scripts/audit-flight-sync-rollback.sql`: 12 kiểm tra đạt trên Supabase thật, dữ liệu thử rollback.
- `scripts/audit-flight-sync-live.mjs`: hai tài khoản tranh cùng ghế chỉ có một người thành công; hai lần gửi cùng khoá trả cùng một đơn; khách khác không tìm được đơn theo khoá. Hai cửa sổ 375px/1366px của cùng khách theo dõi thanh toán, từ chối huỷ cũ, huỷ hoàn và lịch sử có đủ ghế hai lượt. Thanh toán/huỷ chạy đồng thời cho kết quả hợp lệ, trả hết ghế và không hồi sinh đơn đã huỷ. Không lỗi JavaScript, tràn ngang hoặc gọi API ngân hàng.
- Lint và production build đạt; còn cảnh báo regex báo cáo và kích thước chunk có sẵn.

Đã áp dụng migration `20261212006000_flight_demo_booking_sync.sql` lên máy chủ liên kết. Frontend đã build trong workspace; không triển khai hosting frontend công khai trong lần này. API huỷ cũ giữ tương thích cho ứng dụng cũ; giao diện mới dùng API kiểm tra token. Log, ảnh và thông tin tài khoản Demo không đưa vào Git.
