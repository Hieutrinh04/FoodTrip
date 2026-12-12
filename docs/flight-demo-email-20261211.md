# Email vé máy bay Demo — 11/12/2026

Cập nhật 12/12/2026: đơn mới có thể dùng QR tiền thật mức 1/1.000; email phân biệt vé ngân hàng với vé giả lập cũ. Xem [thanh toán thử khách sạn và máy bay](hotel-flight-small-transfers-20261212.md).

## Đã triển khai

Migration `20261212008000_flight_demo_email_notifications.sql` và Edge Function `send-notifications` đã triển khai lên dự án Supabase liên kết.

Các sự kiện mới gồm giữ chỗ, xác nhận thanh toán Demo, huỷ chưa thanh toán, huỷ kèm hoàn tiền Demo và hết hạn. Trigger ghi thông báo cùng giao dịch cập nhật vé. Chỉ tài khoản có email đã xác minh, địa chỉ hợp lệ và không phải tài khoản thử nghiệm mới được xếp hàng email. Tài khoản có metadata `foodtrip_bus_demo` hoặc địa chỉ dành cho kiểm thử vẫn chỉ nhận thông báo trong ứng dụng. Không phát lại những thông báo cũ đã bỏ qua.

## Nội dung và tính nhất quán

- Tiêu đề có `[DEMO]`; nội dung ghi rõ không phải vé hàng không thật và không chuyển khoản/quét QR. Không có giao dịch ngân hàng hoặc xuất vé hãng.
- Email hiển thị mã vé, số hành khách, tuyến/chuyến, giờ Việt Nam, ghế theo thứ tự hành khách của cả hai lượt, tổng tiền và khoản hoàn Demo. Snapshot lấy sau khi lựa chọn ghế đã hoàn tất; không dùng ghế tạm thời của bộ tự xếp.
- Đọc lại quyền sở hữu và trạng thái khi chuẩn bị gửi. Bỏ chỉ dẫn giữ chỗ khi đã thanh toán, huỷ, hết hạn hoặc chuyến đã khởi hành. Biên nhận thanh toán được giữ làm lịch sử, kèm trạng thái huỷ/hoàn hiện tại lúc chuẩn bị email.
- Link mở đúng vé; trang vé vẫn yêu cầu đăng nhập đúng chủ sở hữu và tải trạng thái hiện tại. Nội dung email không chứa tên hành khách, số điện thoại, mật khẩu hay OTP.
- Khi không đọc được ngữ cảnh vé thì hoãn gửi. Payload được lưu trước yêu cầu nhà cung cấp; gửi lại giữ nguyên payload và idempotency key. Quy tắc lease, giới hạn lần thử, backoff và thời hạn gửi lại của hàng đợi dùng chung vẫn áp dụng.
- Thông báo là lịch sử sự kiện; trạng thái có thể tiếp tục thay đổi sau khi email được chuẩn bị. Mở vé để xem trạng thái mới nhất. `sent` là nhà cung cấp chấp nhận, chưa chứng minh thư tới hộp thư; chưa có webhook theo dõi delivery/bounce.

## Kiểm chứng

- 57 kiểm tra Node đạt: mẫu email, provider giả lập, retry, quyền riêng tư, trạng thái vé và hồi quy schema. Lệnh: `node --test --test-skip-pattern="Demo bus coverage" test/fullSchemaPermissions.test.js test/notificationEmail.test.js`. Bỏ ma trận phủ tuyến xe 4.422 cặp vì không liên quan thay đổi email.
- 6 kiểm tra Playwright đạt ở 375px/1280px: email máy bay khứ hồi/hoàn tiền, email tour và trang chẩn đoán cấu hình. Đã xem ảnh chụp mẫu điện thoại, không tràn ngang.
- `scripts/audit-flight-email-rollback.sql`: 13 kiểm tra đạt trên máy chủ thật. Toàn bộ địa chỉ email fixture, thông tin xác minh, chuyến, vé, ghế và thông báo thử nằm trong giao dịch `ROLLBACK`; không gọi nhà cung cấp email.
- Build, lint và Deno check đạt. Lint còn cảnh báo cũ tại `bao-cao/slide-bao-ve/apply_theme.js`; build còn cảnh báo kích thước chunk 3D/bản đồ hiện có.

## Chưa bật gửi thật

Máy chủ chưa có `RESEND_API_KEY`, `EMAIL_FROM`, `SITE_URL`. Người dùng chưa có tên miền. Worker trả `not-configured` trước khi claim hàng đợi; không làm mất lượt gửi chỉ vì chưa cấu hình. Chưa kiểm chứng email tới hộp thư thật.

Khi có tên miền: xác minh domain gửi với Resend, cấu hình sender của domain đó và URL HTTPS công khai của FoodTrip, rồi kiểm chứng giữ chỗ/thanh toán/huỷ hoàn bằng hộp thư của tài khoản thử đã xác minh. Không dùng domain hoặc sender minh hoạ trong bài kiểm tra làm cấu hình thật. Thông báo quá 7 ngày và chỉ dẫn đã lỗi thời được bỏ qua thay vì gửi dồn.
