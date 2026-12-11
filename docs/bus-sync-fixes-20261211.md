# Đồng bộ luồng nhà xe và vé — bản sửa 11/12/2026

## Thay đổi

- Trang vé làm mới khi focus, trở lại tab hoặc có mạng. Vé đang giữ ghế kiểm tra mỗi 4 giây; vé confirmed và khoản hoàn đang chờ kiểm tra mỗi 10 giây. Không polling khi tab bị ẩn.
- Phản hồi đọc cũ bị vô hiệu hoá sau khi thao tác huỷ/xác nhận hoàn tất, nên không thể đưa vé đã huỷ về confirmed. Trang vé được tách trạng thái theo tài khoản và mã vé.
- Lịch sử vé có trạng thái tải/lỗi/rỗng riêng, nút thử lại, giữ dữ liệu thành công gần nhất khi mạng lỗi và cập nhật lại khi người dùng quay lại.
- Form tìm chuyến theo URL cả khi Back/Forward rất nhanh, kể cả khi một chuyển trang đang chờ xử lý. Các thay đổi nháp chưa gửi không làm thay đổi kết quả hoặc liên kết 12Go của lần tìm trước.
- Menu tài khoản trên điện thoại/laptop có liên kết nhà xe theo phạm vi quyền đã xác minh.
- Sơ đồ ghế, quyền/trạng thái nhà xe, bảng tổng quan và manifest cập nhật lại có kiểm soát. Lỗi manifest không còn bị hiển thị như danh sách khách rỗng.
- Thanh toán trực tiếp cho nhà xe được ghi đúng người thu tiền trên vé.

`useBusResource` giữ một snapshot trong component, chặn phản hồi muộn và dọn timer/listener khi rời trang. Không có bộ nhớ đệm công khai dùng chung giữa tài khoản. Quyền và kho ghế vẫn do RPC/database quyết định.

## Kiểm chứng

Bản xuất từ Git index được build riêng để kiểm tra đủ file, không phụ thuộc các sửa đổi 3D/tài liệu chưa đưa vào bản phát hành. Bản này build thành công và đạt 62 kiểm thử nghiệp vụ, schema, phân quyền và danh mục. Bộ kiểm thử Back/Forward được lặp ba lần trên mỗi kích thước 375px/1280px và đạt cả sáu lượt.

Kiểm thử giao diện trên bản xuất Git index đạt 38/38 trường hợp, gồm 22 trường hợp đặt vé/đăng ký nhà xe và 16 trường hợp đồng bộ mới. Bộ kiểm thử dùng module phụ thuộc cài sẵn trong workspace; cấu hình máy chủ kiểm thử cục bộ cho phép đọc riêng thư mục `node_modules` dùng chung để nạp font. Bản build production đã đóng gói font vào assets và không cần thay đổi quyền đọc này khi triển khai.

`e2e/ui/busSync.spec.js` bổ sung các ca kiểm thử: Back/Forward, giữ nháp, tải lại lịch sử sau lỗi, focus/poll cập nhật vé confirmed, phản hồi chậm sau huỷ, menu đúng quyền, dừng polling khi tab ẩn và nhãn thanh toán trực tiếp.

Kiểm tra bản build với Supabase thật đã thực hiện bằng tài khoản Demo: tài khoản/khu vực nhà xe → tìm đúng nhà xe → giữ ghế → QR thật → đối chiếu lịch sử/manifest → huỷ → giải phóng ghế; đồng thời đổi trạng thái vé confirmed ngoài trang vé và xác nhận UI cập nhật khi focus. Các vé kiểm tra được huỷ, không chuyển tiền ngân hàng.

Không dùng nhóm kiểm thử vé xe để khẳng định toàn bộ bộ kiểm thử website đã đạt; các kiểm thử SSR từng bị treo cần xử lý riêng. Việc xác minh giao dịch ngân hàng thực tế cũng tách khỏi kiểm tra render QR.

## Phát hành

Backend đang chạy các migration đến `20261211110000_bus_partner_network.sql`; lần sửa đồng bộ này không cần thay đổi schema. Frontend cần được đưa lên đúng dự án hosting, dùng các biến môi trường Supabase tương ứng. Chưa có URL hoặc dự án hosting liên kết trong workspace; thông tin này đã được hỏi để hoàn tất bước phát hành công khai.

Mật khẩu của 12 tài khoản Demo vẫn chỉ nằm trong thư mục `backups/` bị loại khỏi Git. Các thay đổi 3D, âm thanh và báo cáo còn đang làm không nằm trong gói đồng bộ vé xe.
