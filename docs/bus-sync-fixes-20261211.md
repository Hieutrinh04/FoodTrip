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

## Hoàn thiện thêm: mạng chậm và điều kiện huỷ

Yêu cầu đọc có thời hạn 15 giây. Nếu không phản hồi, màn hình hiển thị lỗi và cho phép tải lại, vẫn giữ snapshot thành công gần nhất. Các lượt đọc hết hạn/đã bị thay thế không thể ghi đè kết quả mới; deadline được dọn khi thao tác hoàn tất hoặc component rời trang.

Hộp huỷ vé có nút thử lại khi không tải được điều kiện huỷ. Nút xác nhận bị khoá khi quote lỗi hoặc vé không còn đủ điều kiện. Nếu thanh toán vừa về khi hộp huỷ đang mở, điều kiện hoàn tiền được đọc lại trước khi xác nhận; lý do và thông tin người dùng đang nhập được giữ. Trường hợp phản hồi huỷ bị lỗi cũng đọc lại vé để phát hiện thao tác đã hoàn tất ở máy chủ.

Luồng chọn nhà xe → chọn chuyến → quay về danh sách giữ nguyên bộ lọc nhà xe. Các ca hồi quy mới kiểm tra thời hạn đọc, phục hồi mạng, quote lỗi, thanh toán đến trong lúc huỷ, chuyển mã vé với phản hồi cũ đến muộn và đăng xuất khỏi trang vé riêng tư.

Đợt kiểm tra bổ sung đạt 50 ca giao diện ở hai kích thước 375px và 1280px (46 ca luồng chính, 4 ca chuyển vé/đăng xuất), 62 ca nghiệp vụ/schema; kiểm tra oxlint và build production cũng đạt. Các ca giao diện dùng backend giả lập để chủ động tạo lỗi mạng và thay đổi trạng thái, không xác nhận giao dịch ngân hàng thật.

## Đồng bộ vận hành, thanh toán và giao diện nhà xe

Đối soát đọc lại mỗi 15 giây khi tab hiển thị; danh sách nhân viên mỗi 30 giây. Cả hai cập nhật khi focus/online, phân biệt lỗi với dữ liệu rỗng, có nút thử lại và giữ kết quả tốt gần nhất. Lỗi tải lại overview không tháo màn hình đang làm việc nên không làm mất bản nháp tài khoản nhận tiền. Khi vai trò chủ xe chuyển thành nhân viên, workspace được tạo lại ở màn hình lịch chạy để bỏ nội dung tài chính trước đó.

Danh sách khách dùng thẻ thay cho bảng rộng, với nút thao tác cao tối thiểu 44px và số điện thoại có thể bấm gọi. Hiển thị tách biệt số tiền cần thu, đã thu trực tiếp, đã trả FoodTrip, chờ hoàn và đã hoàn. Vé huỷ/hết hạn/vắng chưa thanh toán không yêu cầu thu tiền. Nút lên xe cho vé trả trực tiếp ghi rõ xác nhận đã thu tiền, đúng với RPC đánh dấu thanh toán. Thao tác soát vé và đổi phương thức thanh toán được khoá trong khi gửi để tránh yêu cầu chồng chéo. Hộp danh sách khách giữ focus bàn phím, đóng bằng Escape, trả focus về nút mở và khoá cuộn nền.

Yêu cầu QR dùng cùng cơ chế đọc có thời hạn và bảo vệ phản hồi cũ; tự tải lại khi quay về từ ứng dụng ngân hàng. QR bị ẩn ngay khi đồng hồ giữ ghế hết hạn, kể cả khi việc đọc lại trạng thái vé đang chậm. Thông báo trả tiền trực tiếp trên vé chỉ còn hiện khi chưa thanh toán.

Kiểm tra cuối đợt: 66/66 ca Playwright đạt trên 375px và 1280px, gồm đặt vé trực tiếp/online, xung đột ghế, hồ sơ đối tác, bộ lọc nhà xe, khôi phục mạng, đối soát, nhân viên, soát vé, đổi quyền và QR hết hạn. 62/62 ca nghiệp vụ/schema đạt; oxlint, build production và kiểm tra diff đều đạt. Đã xem ảnh danh sách khách ở cả hai kích thước. Backend của các ca UI là fixture để điều khiển lỗi/trạng thái; đợt này không chuyển tiền thật, không thay đổi schema và chưa phát hành frontend công khai.
