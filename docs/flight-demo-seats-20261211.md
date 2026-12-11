# Chọn ghế máy bay Demo — 11/12/2026

## Trải nghiệm

- Sau khi chọn chuyến, mỗi lượt có sơ đồ riêng gồm 12 hàng, 6 ghế mỗi hàng, lối đi giữa C/D. A/F là ghế cửa sổ. Mã ghế từ 1A tới 12F khớp sơ đồ 72 chỗ trong DB.
- Chọn đủ ghế cho từng hành khách ở lượt đi và lượt về. Ghế được gán theo thứ tự bấm; bảng dưới sơ đồ và vé sau đặt hiển thị đúng người/ghế. Không tự sắp xếp lại thứ tự theo mã ghế.
- Hiển thị ghế trống, ghế đã giữ/đặt và ghế đang chọn. Không cho chọn quá số hành khách. Đổi chuyến đi xoá lựa chọn ghế hai lượt; đổi chuyến về chỉ xoá ghế lượt về.
- Sơ đồ cập nhật mỗi 5 giây khi trang đang hiển thị, khi có mạng lại hoặc lấy lại focus. Nếu ghế đã chọn vừa bị giữ, nút đặt bị khoá và khách có thể bỏ ghế đó, chọn ghế khác. Lỗi đọc sơ đồ cũng khoá đặt và có nút tải lại.
- Sau bấm Giữ chỗ Demo, hai lượt được giữ cùng lúc trong 15 phút. Thanh toán/hoàn tiền vẫn là Demo; không có QR hoặc giao dịch ngân hàng.

## Máy chủ

Migration `20261212005000_flight_demo_seat_selection.sql` thêm ba RPC:

- `flight_demo_seatmap`: trả thông tin chuyến và số ghế đã chiếm, không có tên/số điện thoại hay ID đơn của người khác; cho phép xem trước đăng nhập.
- `flight_demo_reserve_seats`: xác thực tài khoản, đủ số ghế, số ghế hợp lệ/không lặp, giá, hành khách và thứ tự hành trình; khoá hai chuyến theo thứ tự cố định và dùng unique key ghế. Nếu một ghế bị chiếm thì cả đơn rollback, không giữ dở lượt đi. Snapshot lưu mã ghế theo đúng thứ tự hành khách.
- `flight_demo_for_request`: tìm lại đơn theo khoá gửi của chính khách khi mất phản hồi. Thử lại trả đúng đơn cũ; đổi nội dung với cùng khoá bị từ chối, đơn đã huỷ không bị khôi phục.

API tự xếp ghế cũ được giữ cho khách hàng ứng dụng cũ và các kiểm tra tương thích. Giao diện mới dùng API chọn ghế. Không thay ghế hoặc dữ liệu của vé cũ.

## Kiểm chứng

- 38 kiểm tra schema/phân quyền đạt, gồm thứ tự ghế khác thứ tự số, trùng ghế ở lượt về rollback cả đơn, tính riêng tư, idempotency, một chiều, thanh toán/hoàn Demo và giữ tương thích API cũ.
- 10 kiểm tra giao diện đạt trên 375px/1280px, gồm hai sơ đồ, ghế bị chiếm khi đang chọn, lỗi mạng, mất phản hồi đặt vé và xác nhận/huỷ hoàn.
- `scripts/audit-flight-seats-rollback.sql`: 14 kiểm tra đạt trên máy chủ thật; fixture rollback, không chuyển tiền.
- `scripts/audit-flight-demo-live.mjs --from=CAH --to=DIN --days=360`: trên 375px/1366px, chọn 1F/1A cho lượt đi, 3A/3B cho lượt về; xác minh vé lưu đúng, xác nhận Demo, tải lại, lịch sử và huỷ hoàn. Không lỗi JavaScript, không tràn ngang và không gọi API thanh toán ngân hàng. Các đơn thử đã huỷ.
- Lint và build đạt; còn cảnh báo regex báo cáo và kích thước chunk đã có.

Đã triển khai migration lên Supabase liên kết; frontend đã build tại workspace, không triển khai hosting công khai trong lần này. Log và ảnh kiểm tra trong `test-results/`; thông tin tài khoản Demo giữ riêng ngoài Git.
