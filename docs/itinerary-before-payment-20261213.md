# Xem và xuất lịch trình trước thanh toán

## Hành vi

- Dịch vụ mở từ trình tạo lịch trình (`source=planner`) được lưu vào giỏ và đưa khách về `/plan`. Chọn chuyến, ghế, phòng hoặc tour ở bước này không gọi API đặt giữ chỗ, tạo đơn hay tạo QR.
- Khách hoàn tất lịch trình, xem ngày/địa điểm/dịch vụ và có thể chỉnh sửa, xuất Excel hoặc In / Lưu PDF. Excel có thêm trang dịch vụ trong đơn.
- Bước xác nhận đặt chung chỉ mở sau nút “Tôi đã xem lịch trình, tiếp tục”. Nếu lịch trình đang làm dở, khách phải hoàn tất trước.
- Lịch trình được gửi cùng lựa chọn đầu tiên và lưu trong `trip_orders.source`. Máy chủ vẫn tính giá, kiểm tra chỗ và xử lý thanh toán như trước; không cần thay đổi schema.
- Đơn đã tạo dùng bản lịch trình gắn với đơn, kể cả khi dữ liệu phiên trên máy đã bị xoá. Mở QR cần xác nhận đã xem; “Xem lại lịch trình” ẩn phần thanh toán.
- Vé/phòng/tour đã giữ từ luồng đặt riêng cũng có bước xem/xuất thông tin hành trình trước khi hiện thanh toán. Khi có lịch trình đang làm, khách được hướng dẫn hoàn tất trước. Huỷ đơn và xử lý hoàn tiền vẫn truy cập được.
- Giữ thông báo chuyến bay mô phỏng và số tiền thử bằng tiền thật. Các tệp xuất là bản xem lịch trình, không phải xác nhận đã thanh toán.

## Kiểm chứng

- Kiểm tra UI tại 375px và 1280px: lưu lựa chọn máy bay/xe/phòng/tour mà không đặt chỗ; xuất Excel/PDF; không mở QR trước xác nhận; đơn mở lại giữ bản lịch trình; xem lại ẩn QR.
- Đợt kiểm tra cuối: 8/8 UI qua. Đợt hồi quy thanh toán/huỷ/hoàn liên quan: 16 ca qua; hai ca đếm nhầm truy vấn cấu hình QR đã được sửa bằng việc bỏ truy vấn cấu hình thanh toán phòng khi chỉ lưu lựa chọn và đã chạy lại thành công.
- 14 kiểm tra Node cho hành trình, xuất tệp, phiên và giỏ qua. 12 kiểm tra PostgreSQL cô lập qua, gồm giữ chỗ, phân bổ tiền, huỷ/hoàn và bảo toàn bản lịch trình qua xác nhận tour, chuẩn bị thanh toán, nhận tiền.
- Build thành công. Lint không lỗi; còn cảnh báo regex có sẵn trong công cụ tạo slide báo cáo.
- UI dùng API giả lập và kiểm tra DB dùng PGlite cô lập; không tạo đơn khách hàng hay chuyển tiền thật trong lần kiểm tra này.
