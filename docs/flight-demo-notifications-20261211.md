# Thông báo vé máy bay Demo — 11/12/2026

Chính sách email đã được bổ sung sau lần kiểm tra này: xem [Email vé máy bay Demo](flight-demo-email-20261211.md). Sự kiện mới của khách có email thật đã xác minh có thể vào hàng đợi; tài khoản thử nghiệm tiếp tục chỉ nhận thông báo trong ứng dụng. Máy chủ hiện chưa có cấu hình gửi email thật.

## Hành vi

- Thông báo trong chuông khi giữ chỗ thành công, xác nhận thanh toán Demo, hết hạn, huỷ chưa thanh toán hoặc huỷ và hoàn tiền Demo. Huỷ vé đã trả tiền được gom thành một thông báo huỷ/hoàn, ghi đúng số tiền, không tạo hai thông báo cùng ý.
- Có mã FTD, tuyến, loại hành trình, ngày giờ khởi hành theo giờ Việt Nam, số hành khách và hướng dẫn bước tiếp theo. Không chèn tên hành khách hoặc số điện thoại vào nội dung thông báo.
- Đường dẫn mở đúng `/flights/ticket/<id>`. Thông báo là sự kiện đã xảy ra; trạng thái hiện tại luôn được đọc lại trên vé. Vé hết hạn không tiếp tục hiện thao tác thanh toán.
- Chuông có bộ lọc Máy bay và nhãn trạng thái Demo. Cập nhật ngay sau thao tác thành công hoặc tìm lại đơn sau mất phản hồi; vẫn kiểm tra định kỳ và khi focus/online như trước. Bộ lọc ở chuông áp dụng cho 30 thông báo gần nhất.
- Tác vụ `ft-expire-flight-demo-holds` chạy mỗi phút, tự giải phóng ghế hết hạn và ghi thông báo ngay cả khi khách đã đóng trang vé. Đã đối chiếu `cron.job_run_details`: lần chạy gần nhất thành công.
- Trang vé có lịch sử thông báo riêng của vé đó, tải lại khi trạng thái đổi và mỗi 10 giây khi đang hiển thị. Lỗi mạng giữ lịch sử gần nhất và có nút thử lại. Khách không đọc được lịch sử thông báo của vé tài khoản khác.
- Khung chuông cuộn trong giới hạn chiều cao, bộ lọc xuống dòng trên màn hình hẹp, phù hợp cả màn hình điện thoại thấp/ngang.

## Đồng bộ dữ liệu

Trigger ghi thông báo trong cùng giao dịch với cập nhật vé. Thông báo giữ chỗ chỉ được tạo sau khi có snapshot hành trình; nội dung không sao chép ghế tự xếp tạm thời trước khi API chọn ghế thay thế. Mở vé sẽ thấy ghế cuối cùng đã lưu.

Unique key theo khách/loại sự kiện/vé ngăn thông báo lặp. Gửi lại đặt, thanh toán, huỷ hoặc đọc lại vé hết hạn không sinh thông báo mới. Giao dịch lỗi rollback cả đơn/ghế lẫn thông báo.

Thông báo Demo được đánh `email_status=skipped`, lý do `demo-in-app-only` ngay lúc ghi. Lần này không gửi email, SMS hoặc push ngoài trình duyệt. Không backfill thông báo giả cho các sự kiện đã xảy ra trước migration; vé cũ vẫn có trạng thái hiện tại và nhận thông báo cho những thay đổi mới.

## Kiểm chứng

- `node --test --test-skip-pattern="Demo bus coverage" test/fullSchemaPermissions.test.js`: 310 kiểm tra đạt, gồm các luồng vé/ghế/thanh toán/huỷ hiện có và kiểm tra riêng cho sự kiện, riêng tư, link vé, không trùng, không đưa email vào hàng đợi. Ma trận phủ tuyến xe 4.422 cặp không liên quan đến thay đổi này được bỏ qua ở lượt hồi quy cuối.
- 26 kiểm tra Playwright đạt trên 375px/1280px cho thông báo máy bay và tour, đặt/chọn ghế, thanh toán/huỷ hoàn, xử lý lỗi và đọc đúng vé. Mẫu màn hình thấp 400px cũng không làm khung chuông vượt viewport.
- `scripts/audit-flight-notifications-rollback.sql`: 10 kiểm tra đạt trên Supabase thật, toàn bộ fixture rollback. Xác minh thông báo giữ chỗ, thanh toán, hoàn đúng số tiền, huỷ chưa trả tiền, hết hạn, không trùng, không lộ thông tin và không cho đọc chéo tài khoản.
- `scripts/audit-flight-demo-live.mjs --from=CAH --to=DIN --days=360`: trên 375px/1366px, chọn ghế hai lượt, giữ, xác nhận Demo, tải lại và huỷ hoàn; timeline có đúng ba sự kiện giữ/đã trả/đã hoàn, bộ lọc chuông tìm đúng mã vé và mở đúng trang. Không gọi ngân hàng, không lỗi JavaScript/tràn ngang; các đơn thử đã huỷ và trả ghế.
- Lint và production build đạt; còn cảnh báo regex báo cáo và kích thước chunk đã có.

Đã triển khai migration `20261212007000_flight_demo_notifications.sql` và `20261212007100_flight_demo_notification_expiry.sql` lên máy chủ liên kết. Frontend đã build trong workspace; không triển khai hosting frontend công khai trong lần này. Bằng chứng kiểm thử trong `test-results/`, thông tin đăng nhập Demo giữ riêng ngoài Git.
