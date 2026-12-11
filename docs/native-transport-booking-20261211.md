# Đặt vé trong FoodTrip — 11/12/2026

Theo lựa chọn của người dùng, máy bay dùng hãng và chuyến bay Demo, không xuất vé thật. Xe khách tiếp tục dùng hệ thống nhà xe đối tác, kho ghế và thanh toán hiện có.

## Giao diện

- `/bus`: tìm chuyến, chọn ghế, thông tin hành khách, QR/trả trực tiếp và quản lý vé trong FoodTrip. Đã bỏ liên kết/popup 12Go ở lỗi và kết quả rỗng; thông tin tìm kiếm được giữ để thử lại.
- `/flights`: tìm chuyến một chiều/khứ hồi theo sân bay, ngày và số khách, sắp xếp theo giờ hoặc giá, chọn từng lượt và nhập họ tên/liên hệ. Giá, hãng và chuyến đều ghi Demo. Không gọi hoặc nhúng website đặt vé khác.
- `/flights/ticket/:id`: mã giữ chỗ Demo, ghế xếp tự động cho từng người/từng lượt, thanh toán Demo, huỷ và hoàn Demo. Mỗi vé cần đúng tài khoản đã đặt.
- `/bookings#flights`: lịch sử riêng cho vé máy bay Demo, giữ trạng thái khi tải lại hoặc quay lại trang.
- Bước chọn di chuyển và kết quả lịch trình dẫn vào các trang FoodTrip, mang theo tuyến/ngày/số khách. Lượt về xe khách cũng dùng tìm chuyến FoodTrip. Có tab chuyển giữa xe khách và máy bay Demo, cùng liên kết trong footer.

## Máy chủ

Migration `20261211170000_flight_demo_booking.sql` đã được áp dụng trên Supabase. Các bảng `flight_demo_departures`, `flight_demo_bookings`, `flight_demo_seats` tách khỏi bảng vé xe và bảng giao dịch thanh toán thật; không tạo SePay receipt, yêu cầu hoàn ngân hàng hay đối soát.

Tìm kiếm tạo lịch Demo theo yêu cầu trong 180 ngày, cho các sân bay trong danh sách được kiểm tra, 3 giờ Demo/ngày và 72 ghế/chuyến. Đây là dữ liệu tổng hợp, không mô tả lịch bay hoặc giá của hãng hàng không thật.

Giữ chỗ một lần cho cả hai lượt với khoá hàng theo thứ tự, kiểm tra giá/sức chứa trên máy chủ và request key để gửi lại không tạo thêm vé. Giữ chỗ hết hạn sau 15 phút; đọc/tìm kiếm dọn ghế hết hạn. Xác nhận Demo và huỷ có tính lặp an toàn. Huỷ trước giờ bay mở lại cả hai lượt và hoàn 100% tiền Demo đã xác nhận; vé chưa trả không tạo hoàn tiền. Ghế Demo của tài khoản được xoá cùng dữ liệu tài khoản, không chặn xoá tài khoản bằng một nghĩa vụ tài chính giả.

Các bảng có RLS, API trực tiếp bị thu hồi cho anon/authenticated, chỉ truy cập qua RPC đã kiểm tra danh tính. API công khai chỉ trả số chỗ, không trả tên/số điện thoại người đặt. Trang vé và lịch sử được gắn phạm vi tài khoản; polling/refresh dùng cùng cơ chế bảo vệ phản hồi cũ của vé xe.

## Xác minh máy chủ thật

Đã dùng tài khoản Demo có sẵn, chạy bản build local kết nối Supabase thật ở 375px và 1366px: chọn hai lượt → giữ chỗ cho hai người → xác nhận thanh toán Demo → tải lại vé → huỷ → xác nhận hoàn đủ và lịch sử khớp DB. Không có JavaScript error, tràn ngang hoặc request tới SePay.

Hai vé kiểm tra đều đã huỷ/refunded, không còn ghế thuộc chúng. Kiểm tra toàn bộ bảng Demo sau chạy cho kết quả 0 ghế của vé cancelled/expired và 0 trường hợp lệch số ghế so với số khách × số lượt.

Kiểm tra tự động: 64 ca nghiệp vụ/schema đạt. Nhóm UI gồm 56 ca riêng biệt ở 375px/1280px: 52 ca xe/lịch trình và 4 ca máy bay; sau khi sửa tên truy cập của liên kết lịch sử vé, nhóm 4 ca máy bay được chạy lại và đạt toàn bộ. Lint, build production và kiểm tra diff đạt. Đã xem ảnh trang tìm/chọn chuyến ở cả hai kích thước.

Script chạy lại: mở production preview local ở `http://127.0.0.1:4187`, rồi chạy:

```powershell
node scripts/audit-flight-demo-live.mjs --run --project=bnxqxraqmyemxfdunhar --credentials=backups/bus-demo-accounts-20261211.json
```

File credentials bị loại khỏi Git. Script chỉ dùng tài khoản Demo, không mock network và tự huỷ vé do nó tạo; kết quả chi tiết nằm trong `test-results/flight-demo-live.json` và `flight-demo-live-integrity.json`.

## Giới hạn

Cập nhật giao diện theo yêu cầu dùng chung một phiên: `/tickets?type=bus` và `/tickets?type=flight` là cùng trung tâm đặt vé, chuyển loại bằng tab trong cùng cửa sổ. Các liên kết từ lịch trình, lịch sử và footer không mở tab mới. Mỗi loại nhớ bản nháp tuyến; ngày đi và số khách được mang sang loại còn lại. Chỉ các trường tìm kiếm công khai được giữ trong sessionStorage của tab, không lưu tên hành khách, điện thoại, vé hoặc token. Đường dẫn `/bus` và `/flights` cũ tiếp tục hoạt động để không làm hỏng liên kết đã có.

Màn hình tìm xe khách đã dùng cùng bố cục với máy bay: chiều rộng, kiểu nhãn/ô nhập, nút tìm dưới form, thẻ chuyến và cột thông tin bên phải (xếp dưới trên điện thoại). Có sắp xếp theo giờ, giá, thời gian chạy và lọc loại xe. Tổng giá tham khảo chỉ tính từ chuyến đang hiển thị còn đủ ghế cho số khách của lượt tìm đã gửi; nhập nháp chưa bấm tìm không đổi giá/kết quả. Luồng chọn ghế và thanh toán hiện có được giữ nguyên.

Xe khách đã có Một chiều/Khứ hồi và ngày về. Tìm khứ hồi gọi tìm kiếm hai chiều với ngày tương ứng, hiển thị kết quả/lỗi riêng từng lượt, dùng chung sắp xếp và lọc. Tổng tham khảo hai lượt chỉ hiện khi cả hai chiều có chuyến còn đủ chỗ. Bước chọn ghế giữ ngữ cảnh tuyến/ngày của khứ hồi; trang vé cho tìm lượt còn lại hoặc quay lại cả hai danh sách. Ngữ cảnh được kiểm tra khớp tuyến và ngày của chuyến thực tế, không nhận URL điều hướng tuỳ ý.

Khứ hồi xe khách gồm hai vé độc lập, không phải một đơn thanh toán gộp: mỗi lượt giữ ghế, thanh toán QR/trực tiếp, huỷ và hoàn theo nhà xe riêng. Không tự đặt/thu tiền/huỷ lượt thứ hai. Người dùng cần chọn giờ về sau khi lượt đi đến nơi. Lựa chọn này được ghi rõ ở màn hình tìm, chọn ghế và trang vé; không thay đổi nghiệp vụ tiền ở máy chủ.

Đây là luồng máy bay Demo hoàn chỉnh trong ứng dụng. Chưa có nguồn tồn chỗ hãng thật, PNR hãng, vé điện tử thật hoặc quyền xuất vé. Cổng thanh toán thật của xe khách không được áp dụng cho máy bay Demo. Frontend đã kiểm tra qua preview local; chưa xác minh hosting công khai.
