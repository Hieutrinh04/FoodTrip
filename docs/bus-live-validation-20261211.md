# Kiểm tra vé xe với máy chủ thật — 11/12/2026

Đã kiểm tra dự án Supabase `bnxqxraqmyemxfdunhar` bằng ba tài khoản Demo có sẵn, với khách đặt vé và chủ xe là hai người dùng khác nhau. Không chuyển tiền ngân hàng, không sửa trạng thái thanh toán của vé thật để giả lập một khoản thu.

## Kết quả API và trình duyệt

7/7 nhóm kiểm tra qua Auth, PostgREST và Edge Function thật đạt:

- Giữ ghế online khớp giữa vé, lịch sử khách, manifest nhà xe, overview và kho ghế.
- Endpoint QR trả đúng số tiền và mã của vé; vé vẫn chưa thanh toán khi chưa có tiền.
- Tài khoản khác không được đọc, huỷ, xem điều kiện hoàn hoặc lấy QR của vé; nhà xe khác không được xem manifest.
- Vé thông thường không thể gọi API xác nhận thanh toán giả lập.
- Huỷ vé chưa trả tiền mở ghế, bỏ khỏi manifest và giữ bản ghi huỷ trong lịch sử.
- Bốn yêu cầu đồng thời cùng request key trả cùng một vé; gửi lại sau huỷ không chiếm ghế lần nữa.
- Hai khách tranh cùng một ghế chỉ có một người đặt thành công; API công khai không lộ tên/số điện thoại người giữ ghế.

Frontend production preview trên máy local kết nối Supabase thật cũng đạt ở 375px và 1366px. Hai browser context dùng phiên khách và chủ xe độc lập. Khách đặt vé online và thấy QR; chủ xe thấy vé trong manifest; sau khi khách huỷ, manifest tự cập nhật qua polling, không bấm tải lại. Lịch sử khách và kho ghế khớp trạng thái huỷ, không lỗi JavaScript hoặc tràn ngang.

## Thanh toán và hoàn tiền trên DB thật

18/18 kiểm tra trong transaction có ROLLBACK đạt, dùng các thủ tục đã triển khai và payload chuyển khoản tổng hợp:

- Chuyển thiếu giữ nguyên vé held; webhook lặp không cộng tiền lần nữa; nộp phần còn thiếu xác nhận vé paid.
- Trạng thái paid khớp giữa vé, lịch sử khách và manifest nhà xe.
- Huỷ trong hạn báo đúng số tiền hoàn; thiếu tài khoản nhận hoàn bị từ chối và không đổi vé.
- Huỷ vé đã trả tiền tạo refund_pending, giải phóng ghế và xuất hiện trong hàng đợi hoàn tiền của quản trị.
- Thao tác hoàn tất hoàn tiền cập nhật refunded cho khách.
- Giữ ghế hết hạn giải phóng kho; tiền đến muộn chỉ lấy lại ghế nếu ghế còn trống.
- Nếu ghế đã có người đặt lại, không lấy ghế của người khác và ghi nhận giao dịch `seats-gone`.
- Tiền chuyển vào vé trả trực tiếp được ghi nhận `pay-operator`; không tự đánh dấu nhà xe đã thu.
- Bộ đếm giao dịch cần xem khớp cả hai trường hợp ngoại lệ trên.

Các payload tổng hợp không đi qua ngân hàng hoặc webhook có chữ ký. Đã kiểm tra riêng endpoint webhook thật từ chối yêu cầu không xác thực với HTTP 401. Cần giao dịch ngân hàng có kiểm soát để xác minh trọn chuỗi ngân hàng → SePay → webhook và việc ngân hàng thực sự trả tiền hoàn; kết quả transaction rollback không thay thế bước này.

## Lỗi đã sửa và triển khai

Giao dịch tiền đến muộn khi hết ghế có trong ledger nhưng thiếu trong bộ lọc/counter “Cần xem”. Đã bổ sung `seats-gone` và `pay-operator` vào danh sách cùng bộ đếm phía máy chủ qua migration `20261211150000_bus_payment_attention.sql`.

Query quản trị nay đọc cả provider và liên kết vé xe/tour, lọc giao dịch cần xem theo provider thật để khớp counter, hiển thị rõ ngoại lệ và loại vé. Nút gán giao dịch vào đơn đặt phòng không còn hiện cho khoản chuyển đã gắn với vé xe/tour; chức năng gán hiện tại chỉ hỗ trợ đặt phòng.

63/63 kiểm tra nghiệp vụ/schema, 2/2 ca UI hồi quy quản trị trên 375px/1280px, oxlint và build production đạt. Migration đã áp dụng trên máy chủ; frontend được kiểm tra qua preview local, chưa xác minh hoặc triển khai lên hosting công khai.

## Kiểm tra sau dọn dữ liệu

5 vé Demo phát sinh qua API và trình duyệt đều đã huỷ, không còn ghế thuộc các vé kiểm tra. Bản ghi vé huỷ được giữ theo nghiệp vụ thông thường. Transaction rollback không để lại vé, receipt, thông báo hoặc dấu hoàn tiền tổng hợp.

Kiểm tra toàn DB sau chạy: 0 ghế thuộc vé cancelled/expired; 0 vé held/confirmed lệch số ghế so với bảng kho ghế; 0 receipt mang tài khoản QA-ROLLBACK; 0 vé của nhóm rollback.

## Chạy lại có chủ đích

Chỉ chạy với file tài khoản Demo riêng tư bị loại khỏi Git, không dùng tài khoản khách thật:

```powershell
node scripts/audit-bus-live.mjs --run --project=bnxqxraqmyemxfdunhar --credentials=backups/bus-demo-accounts-20261211.json
npx supabase db query --linked --file scripts/audit-bus-server-rollback.sql --output json
```

Kiểm tra browser cần build và mở preview ở `http://127.0.0.1:4187`, rồi chạy `scripts/audit-bus-live-ui.mjs` với cùng tham số. Script không mock network và tự huỷ vé do chính nó tạo. Dừng preview sau khi kiểm tra. Báo cáo chi tiết nằm trong `test-results/bus-server-audit.json`, `bus-server-browser-audit.json`, `bus-server-rollback.json` và `bus-server-final-integrity.json`, không chứa mật khẩu/token.
