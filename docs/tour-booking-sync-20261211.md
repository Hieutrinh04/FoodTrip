# Đồng bộ đặt tour, thanh toán và huỷ hoàn — 11/12/2026

## Thay đổi

- Giữ chỗ và lưu phương thức thanh toán trong cùng giao dịch: lựa chọn không hợp lệ sẽ không để lại đơn hoặc giữ ghế. Mỗi yêu cầu có khoá chống tạo trùng và dấu vết nội dung; gửi lại sau mất kết nối có thể tìm lại đơn của chính khách đó. Đơn đã huỷ không bị khôi phục khi gửi lại.
- API chi tiết tour và dữ liệu lưu vào lịch trình giữ đủ lựa chọn thanh toán, giá theo nhóm khách và lưu trú. Lịch trình cũ thiếu phương thức được chọn mặc định hợp lệ theo nhà tour.
- Trang thanh toán kiểm tra lại toàn bộ điều kiện mỗi 4 giây khi đang mở, cũng như khi có mạng hoặc quay lại trang. Không tiếp tục hiển thị QR sau lỗi đọc, huỷ đơn, chờ hoàn, đổi sang trả trực tiếp hoặc khởi hành.
- QR chuyển khoản thiếu chỉ yêu cầu số tiền còn lại. Khi đã nhận một phần tiền, máy chủ chặn đổi sang thanh toán trực tiếp.
- Lịch sử khách cập nhật mỗi 10 giây; cổng nhà tour mỗi 15 giây; danh sách hoàn tiền mỗi 10 giây khi đang mở. Lỗi mạng giữ dữ liệu gần nhất và có thông báo thử lại. Tải lại cổng nhà tour không tháo toàn bộ màn hình làm mất nội dung đang nhập.
- Huỷ đơn đã nhận một phần tiền tạo yêu cầu hoàn đúng số đã nhận, dùng cùng quy trình nhập tài khoản và xác nhận hoàn. Khách và nhà tour thấy số tiền hoàn; biên nhận thiếu đã hoàn được đánh dấu riêng để không còn nằm trong hàng đợi thiếu tiền.
- Xác nhận hoàn tour yêu cầu tài khoản hợp lệ và mã kiểm tra gắn với số tiền, trạng thái, ngân hàng và chủ tài khoản đã xem. Thay đổi tài khoản trong lúc xác nhận bị từ chối và tải lại. Gửi xác nhận lặp lại giữ nguyên mã giao dịch hoàn ban đầu. Endpoint cũ không còn cho tài khoản ứng dụng gọi trực tiếp.

## Triển khai máy chủ

Đã áp dụng bốn migration `20261211230000` đến `20261211233000` trên Supabase liên kết và triển khai lại Edge Function `sepay-create-payment`. Migration giữ nguyên dữ liệu đơn, tour và lịch khởi hành cũ.

Giao diện đã build tại workspace; không có bằng chứng triển khai lên một hosting frontend công khai trong lần làm này.

## Kiểm chứng

- `node --test test/fullSchemaPermissions.test.js test/tourTrip.test.js`: 42 kiểm tra đạt. Bao gồm toàn bộ migration, phân quyền nhiều bên, giữ chỗ, phương thức thanh toán, chống trùng, thanh toán từng phần, hoàn đủ/hoàn phần nhận được và bảo vệ xác nhận hoàn.
- Playwright: 26 kiểm tra đạt ở 375px và 1280px cho giữ chỗ khi mất phản hồi, cập nhật thanh toán/lịch sử, đổi trạng thái QR, xác nhận hoàn cũ và lịch tự động. Sau bổ sung hiển thị số tiền hoàn từng phần, chạy lại 8 kiểm tra liên quan và đều đạt.
- `scripts/audit-tour-booking-sync-rollback.sql`: 20 kiểm tra đạt trên máy chủ thật. Các biên nhận là dữ liệu giả lập trong giao dịch `ROLLBACK`; không chuyển tiền qua ngân hàng.
- `scripts/audit-tour-schedules-live.mjs`: mở giao diện production preview 375px/1366px, dùng tài khoản Demo đặt và huỷ giữ chỗ thật qua API. Kiểm tra ghế trừ/trả đúng, dữ liệu được lưu, không lỗi JavaScript/không tràn ngang; Edge Function không trả QR khi chưa xác nhận hoặc đã huỷ. Cả 57 tour có lịch và có kết quả tìm ngày xa.
- Đối chiếu dữ liệu: 2/2 đơn trước thay đổi nguyên vẹn, 57 tour có lịch tương lai, không còn biên nhận SQL giả lập hoặc giữ chỗ Demo của lần kiểm thử.
- Lint và production build đạt. Còn cảnh báo lint có sẵn ở `bao-cao/slide-bao-ve/apply_theme.js` và cảnh báo kích thước chunk build.

## Giới hạn

Đồng bộ giao diện dùng kiểm tra định kỳ và khi quay lại trang, không phải cập nhật tức thời qua WebSocket. Việc chuyển tiền hoàn thực tế vẫn do quản trị viên thực hiện rồi nhập mã giao dịch để xác nhận; chưa thử giao dịch ngân hàng thật. Chuyển thừa hoặc chuyển đến sau khi đơn đã huỷ vẫn cần đối soát theo hàng đợi thanh toán hiện có.

Bằng chứng chi tiết và bản sao dữ liệu ở `test-results/`, `backups/` được bỏ qua trong Git để giữ riêng dữ liệu tài khoản và giao dịch.
