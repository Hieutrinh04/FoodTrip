# Email đặt tour, thanh toán và huỷ hoàn — 11/12/2026

## Trạng thái thực tế

Chủ dự án xác nhận chưa có tên miền. Máy chủ cũng chưa có `RESEND_API_KEY`, `EMAIL_FROM`, `SITE_URL`. Chưa thể kiểm chứng email tới hộp thư khách/nhà tour. Không tạo địa chỉ gửi giả và không bật sender onboarding để gửi cho khách.

Cron `ft-send-emails` đang bật, URL dispatch đúng và secret cron được xác thực với Edge Function thật. Sau triển khai, gọi qua `pg_net` nhận HTTP 503 `not-configured`, liệt kê đúng ba cấu hình thiếu, không nhận gửi hoặc bỏ qua email nào. Đây là trạng thái thiếu cấu hình có chủ đích, không phải xác nhận gửi email thành công.

## Thay đổi

- Kiểm tra đầy đủ cấu hình trước khi claim: email mới được giữ nguyên trong hàng đợi nếu chưa bật dịch vụ. Không đánh hàng loạt thành `skipped` vì thiếu khoá như trước.
- Mỗi lô tối đa 10 email, có lease riêng cho từng bản ghi và thời gian thu hồi sau 5 phút. Chỉ đúng lease mới được ghi nhận kết quả. Tiến trình cũ không ghi đè kết quả lần chạy mới.
- Lưu chính xác payload trước HTTP và dùng `Idempotency-Key` gắn với ID thông báo. Nếu nhà cung cấp đã nhận nhưng mất phản hồi/lưu kết quả thất bại, lần thử sau giữ nguyên nội dung, người nhận và mã chống trùng. Nếu email tài khoản thay đổi, dừng thay vì gửi lại vào địa chỉ cũ.
- Lỗi mạng/429/5xx được thử lại có giãn cách; lỗi từ chối cố định dừng và ghi mã lỗi đã lược bỏ thông tin riêng. Tối đa 3 lần; dừng sau cửa sổ 23 giờ để không tự gửi lại sau khi khoá chống trùng hết hạn. Resend công bố thời gian giữ khoá 24 giờ: [Idempotency Keys](https://resend.com/changelog/idempotency-keys).
- Trước gửi, bỏ chỉ dẫn yêu cầu/đã xác nhận nếu tour đã chuyển trạng thái; bỏ email chờ hoàn/lưu tài khoản khi hoàn đã xong. Biên nhận thanh toán và hoàn tiền vẫn là bằng chứng sự kiện, có ngày giờ Việt Nam và lời nhắc mở đơn để xem trạng thái hiện tại. Không gửi sự kiện cũ quá 7 ngày hoặc tới quản lý đã bị gỡ quyền.
- Chặn tài khoản chưa xác minh email, địa chỉ Demo/test; không gọi nhà cung cấp cho các trường hợp này.
- Email tiếng Việt có HTML và plain text, liên kết đúng đơn khách hoặc đúng nhà tour; escape nội dung, chỉ cho link cùng website HTTPS. Mẫu được kiểm tra ở kích thước điện thoại và laptop.
- Trang quản trị có số email chờ/lỗi/bỏ qua/nhà cung cấp đã nhận trong 7 ngày và thông báo thiếu cấu hình. Đã sửa thanh công cụ quản trị tràn ngang trên điện thoại.

`email_status=sent` có nghĩa nhà cung cấp đã trả ID nhận yêu cầu, chưa chứng minh thư đã tới hộp thư. Chưa tích hợp xác nhận delivered/bounced từ webhook nhà cung cấp trong lần này. Email bỏ qua từ hệ thống cũ không tự đưa lại vào hàng đợi để tránh gửi dồn nội dung cũ.

## Kiểm chứng

- `node --test test/notificationEmail.test.js test/fullSchemaPermissions.test.js`: 48 kiểm tra đạt; gồm quyền, lease cạnh tranh, khôi phục lease, đóng băng nội dung, lỗi ghi nhận sau provider acceptance, lỗi mạng/API, địa chỉ người nhận thay đổi và bỏ thông báo cũ.
- `deno check` cho `send-notifications` và `system-readiness`: đạt.
- 8 kiểm tra Playwright đạt cho mẫu email, URL đơn, giờ Việt Nam, bảng thông báo và trang quản trị ở 375px/1280px. Không gửi email trong các kiểm tra này.
- `scripts/audit-tour-email-rollback.sql`: 11 kiểm tra queue đạt trên máy chủ thật, toàn bộ fixture rollback, không gọi nhà cung cấp email.
- Lint và production build đạt; còn cảnh báo regex báo cáo và chunk build có sẵn.
- Đã triển khai migration `20261212002000_notification_email_delivery.sql`, Edge Functions `send-notifications`, `system-readiness`. Giao diện build tại workspace, chưa triển khai hosting frontend công khai.

## Khi có tên miền

1. Có URL website HTTPS công khai và domain/email gửi được Resend xác minh. Cấu hình `RESEND_API_KEY`, `EMAIL_FROM`, `SITE_URL` trong Supabase Secrets; không commit khoá vào Git. SMTP đăng nhập/khôi phục mật khẩu thuộc cấu hình Supabase Auth riêng.
2. Xác minh SPF/DKIM và quyền gửi của API key. Đối chiếu trạng thái quản trị, cron và queue.
3. Kiểm thử có kiểm soát với email thật do chủ dự án chỉ định cho khách/nhà tour: đặt, xác nhận, nhận tiền, huỷ, chờ hoàn, hoàn tất. Đối chiếu ID nhà cung cấp và hộp thư/spam. Không dùng dữ liệu thanh toán giả ngoài giao dịch rollback để tạo thư cho khách thật.
4. Bổ sung webhook được xác thực cho delivered/bounced/complained khi kết nối nhà cung cấp và địa chỉ nhận webhook đã sẵn sàng.
