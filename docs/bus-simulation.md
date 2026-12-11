# Nhà xe giả lập FoodTrip

Hệ thống dùng cùng database, sơ đồ ghế và luồng đặt vé với nhà xe đối tác. Nhà xe giả lập không cung cấp vận chuyển hoặc thu tiền thật. Tên nhà xe luôn có chữ “Giả lập”, kể cả khi được hiển thị bằng phiên bản giao diện cũ.

## Kho chuyến

Ba nhà xe hệ thống: FoodTrip Bắc Bộ, FoodTrip Miền Trung và FoodTrip Nam Bộ. Tám cặp tuyến, tổng cộng 16 chiều:

- Hà Nội ↔ Sa Pa, Ninh Bình, Hạ Long.
- Đà Nẵng ↔ Huế, Hội An.
- TP. Hồ Chí Minh ↔ Đà Lạt, Vũng Tàu, Cần Thơ.

Mỗi chiều có xe riêng, sơ đồ ghế ngồi/limousine/giường nằm/cabin và hai giờ chạy 07:00, 17:00 theo giờ Việt Nam. Giá là số minh hoạ. Migration tạo lịch từ hôm nay đến ngày thứ 30; cron `ft-refresh-simulated-buses` bổ sung mỗi ngày lúc 00:10 giờ Việt Nam. Những giờ đã qua không được thêm mới.

Việc bổ sung lịch chỉ thêm chuyến còn thiếu. Nó không xoá vé, giải phóng ghế đang đặt, sửa giá chuyến cũ hoặc tự mở lại nhà xe/tuyến đã tạm dừng. Quản trị viên cũng có thể tạo xe, tuyến và lịch bằng trang `/partner/bus`; các tuyến tự tạo dùng cơ chế lên lịch thủ công của trang này.

## Đặt vé

Người dùng đăng nhập, chọn chuyến và ghế tại `/bus`. Yêu cầu đặt vé được lưu trong `bus_tickets` và `bus_ticket_seats`, gắn với tài khoản và khoá chống gửi lặp. Khoá duy nhất `(trip_id, seat_code)` ngăn đặt trùng ghế.

Với cách thanh toán giả lập, ghế được giữ 15 phút. RPC `bus_confirm_simulated_payment` chỉ xác nhận vé giả lập thuộc người gọi, chưa hết hạn. Gửi lại yêu cầu xác nhận trả cùng vé. Có thể chọn xác nhận ngay để lưu vé mà không thực hiện bước thanh toán. Vé xuất hiện ở `/bookings#bus` và vẫn tồn tại sau khi tải lại trang hoặc đăng nhập lại.

Huỷ vé giải phóng ghế. Khoản hoàn đủ điều kiện được ghi nhận tự động là hoàn giả lập, không cần thông tin ngân hàng. Vé và lịch sử huỷ vẫn được lưu.

## Phân tách tiền thật

`bus_operators.is_simulated` là cờ do hệ thống đặt, không phải tham số khách hàng có thể gửi khi giữ ghế. `bus_tickets.is_simulated` được database sinh từ snapshot của chuyến.

- Giao diện vé giả lập không gọi API tạo VietQR và không hiển thị tài khoản nhận chuyển khoản.
- Edge Function từ chối tạo QR cho vé giả lập, kể cả khi được gọi trực tiếp.
- Bộ xử lý SePay không xác nhận vé giả lập từ giao dịch ngân hàng; bộ xử lý phòng, tour và vé xe thật được giữ trong hàm private.
- Vé giả lập không được chọn vào đối soát, kể cả khi đã xác nhận thanh toán và chuyến đã chạy.

## Quản trị và kiểm thử

Quản trị viên xem các nhà xe hệ thống ở tab nhà xe, bổ sung lịch bằng `admin_refresh_simulated_buses`, và quản lý xe/tuyến/chuyến/hành khách tại `/partner/bus`. Người dùng thông thường không có quyền bổ sung kho chuyến hoặc quản trị nhà xe hệ thống. Tạm khoá nhà xe hoặc ngừng xuất bản tuyến để dừng nhận đặt vé.

Kiểm thử:

```powershell
node --test --test-concurrency=2
npx playwright test --config=e2e/playwright.ui.config.js busBooking.spec.js
supabase db query --linked --file test/busSimulationRemoteRollback.sql
```

Playwright dùng backend giả lập cục bộ và chặn kết nối ngoài. Kiểm thử SQL cuối chạy trong một transaction rồi rollback toàn bộ tài khoản, vé và thông báo thử. Nó không thực hiện cuộc gọi ngân hàng. Để triển khai schema, chạy migration `20261211090000_foodtrip_simulated_buses.sql` rồi deploy `sepay-create-payment`; giao diện cần được build/deploy cùng phiên bản hỗ trợ giả lập.

## Kiểm chứng ngày 11/12/2026

Migration và Edge Function đã triển khai vào Supabase đang cấu hình. Máy chủ có 3 nhà xe, 16 xe, 16 tuyến và 976 chuyến sắp chạy tại thời điểm kiểm tra. API công khai trả hai chuyến cho ngày kế tiếp trên các tuyến Hà Nội–Sa Pa, Đà Nẵng–Hội An và TP. Hồ Chí Minh–Đà Lạt, với cờ và tên giả lập đầy đủ.

50 kiểm thử nghiệp vụ liên quan và 16 kiểm thử giao diện ở 375px/1280px đạt; lint các file thay đổi và production build đạt. Hai script SQL rollback cho vé thật và vé giả lập đều đạt trên máy chủ. Bộ kiểm thử tổng thể chưa được xác nhận đạt: hai kiểm thử SSR trong `publicContent.test.js` và `rolePortals.test.js` bị treo khi tải module bằng Vite và hết thời gian 45 giây khi chạy riêng. Không chỉnh các kiểm thử này để bỏ qua lỗi.

Giao diện mới đã có trong workspace, chưa push Git hoặc deploy frontend trong lần triển khai này.
