# Đơn chuyến đi và thanh toán chung — 13/12/2026

Khách có thể thêm tour, phòng khách sạn, ghế xe một chiều/khứ hồi và vé máy bay Demo vào giỏ chuyến đi. Giỏ được giữ theo phiên và tài khoản; đăng xuất/chuyển tài khoản không làm lộ lựa chọn của người trước. Các nút đặt riêng vẫn sử dụng luồng hiện có. Dịch vụ cần hỗ trợ FoodTrip thu tiền online mới được gộp vào một QR; chuyến bay vẫn là FoodTrip Air Demo.

## Luồng khách hàng

1. Dùng **Thêm vào giỏ chuyến đi** ở thẻ tour hoặc màn hình chọn phòng/ghế. Thao tác này chưa giữ chỗ, chưa gửi đơn và chưa thu tiền.
2. Mở `/checkout`, kiểm tra từng dịch vụ, ngày, hành khách, ghế, giá niêm yết và thông tin liên hệ. Sửa một mục sẽ thay thế mục đó; sửa cặp vé xe sẽ thay thế cả hai lượt.
3. Bấm **Kiểm tra toàn bộ đơn**, sau đó **Xác nhận đặt chung**. Chỉ bước xác nhận mới gọi RPC tạo đơn. Mã yêu cầu và toàn bộ payload được giữ khi mất phản hồi, giúp kiểm tra lại cùng đơn sau khi tải lại trang.
4. Nếu có tour, gửi yêu cầu giữ chỗ tour và chờ nhà tour xác nhận. Phòng/ghế chưa bị giữ trong khoảng chờ này. Khi nhà tour xác nhận, khách bấm **Kiểm tra chỗ & mở thanh toán chung**. Nếu không có tour, máy chủ giữ các dịch vụ ngay trong giao dịch tạo đơn.
5. Phòng và ghế được đặt đồng thời trong một giao dịch. Nếu bất kỳ dịch vụ nào hết chỗ hoặc đổi giá, các lượt giữ mới cùng giao dịch bị hoàn tác. Một QR chỉ xuất hiện khi toàn bộ dịch vụ đủ điều kiện. Hạn thanh toán lấy thời hạn ngắn nhất của các lượt giữ.
6. Hiển thị riêng giá niêm yết và tiền thực chuyển theo chính sách từng dịch vụ. Giữ mức Demo 1/1.000 hiện có cho khách sạn/máy bay/nhà xe Demo; không tự giảm tiền tour hay nhà xe thật.

## Ghi nhận tiền và đồng bộ

- `trip_orders`, `trip_order_items`, `trip_order_receipts` là phần quản lý chung. Từng dịch vụ vẫn có đơn gốc trong hệ thống khách sạn, tour, nhà xe hoặc máy bay để đối tác sử dụng danh sách khách và quy trình huỷ hoàn hiện có.
- `apply_sepay_transfer` nhận một mã chung và xử lý một chuỗi biên nhận ngân hàng. Khoá mã giao dịch chống ghi trùng, khoá đơn/dịch vụ trước khi quyết toán.
- Tiền thiếu chưa xác nhận riêng bất kỳ dịch vụ nào. Khi nhận đủ, toàn bộ trạng thái thanh toán và phân bổ tiền được ghi trong cùng giao dịch. Một lỗi giữa chừng giữ lại biên nhận, hoàn tác mọi xác nhận con và chuyển tiền sang phần cần hoàn.
- Sổ `payment_transactions` chứa các dòng phân bổ với ID nội bộ âm và `trip_order_item_id`; mã giao dịch ngân hàng thật nằm trong `trip_order_receipts` và `raw.aggregate_transaction_ids`. Không cộng cả biên nhận tổng lẫn các phân bổ để tránh tính hai lần.
- Các đầu QR riêng nhận biết dịch vụ thuộc đơn chung và dẫn về đơn chung; mã chuyển khoản con cũng được quy về đơn chung. VNPay không mở thanh toán riêng cho phòng đã được gộp.
- Tiền đến muộn, chuyển dư hoặc chuyển vào đơn đã huỷ được theo dõi thành tiền chưa phân bổ cần hoàn. Khách cung cấp tài khoản nhận hoàn; quản trị ghi nhận giao dịch hoàn có số tiền và token đối chiếu. Không tự chuyển tiền hoàn và không đánh dấu đã hoàn khi chưa có mã giao dịch quản trị xác nhận.
- Huỷ hoàn dịch vụ đã thanh toán dùng quy trình dịch vụ gốc. Khoản hoàn dịch vụ và khoản tiền dư của đơn chung được hạch toán riêng, tránh hoàn trùng.
- Màn hình vận hành/tài chính chung có hàng đợi tiền cần hoàn của đơn chuyến đi; số tiền thu/hoàn cộng đúng tiền chưa phân bổ, không cộng lại phần đã phân bổ. Lịch chạy `ft-refresh-trip-orders` cập nhật đơn hết hạn và tour bị từ chối mỗi phút.

## Triển khai

Migration riêng: `20261213110000_trip_orders.sql`. Migration tạo cờ `trip_orders_enabled=false` để chưa nhận đơn chung trước khi triển khai đủ các đầu QR. Không đẩy các migration khác ngoài phạm vi.

Đã triển khai hai Edge Function `sepay-create-payment` và `vnpay-create-payment`, giữ `verify_jwt=false` như trước. Hàm tự kiểm tra token người dùng và quyền sở hữu trước khi trả dữ liệu thanh toán. Bật tính năng sau kiểm tra bằng `scripts/enable-trip-orders.sql`. Webhook SePay hiện có dùng dispatcher cơ sở dữ liệu mới; không cần đổi khoá hoặc thêm nhà cung cấp API.

Các bản sao định nghĩa hàm trước cập nhật và log kiểm tra ở thư mục `backups/` được Git bỏ qua. Không ghi khoá bí mật vào tài liệu hoặc Git.

## Kiểm chứng

- PostgreSQL/PGlite: 9 kiểm tra đơn chung gồm đủ bốn dịch vụ, chờ tour, giữ nguyên yêu cầu, quyền truy cập, giá/chỗ thay đổi, hoàn tác giữ chỗ, lỗi giữa lúc ghi nhận tiền, thanh toán thiếu, nhận lặp, nhận muộn, chuyển dư và báo cáo không cộng trùng.
- Kiểm tra giỏ: thay ngày/chuyến thay đúng mục cũ; cặp vé xe được thay cùng nhau; giới hạn 20 dịch vụ.
- Bộ hồi quy thanh toán/quyền: 57 kiểm tra đạt, một bài tạo mọi tuyến xe Demo không liên quan bị bỏ qua để giới hạn tải CPU/bộ nhớ. Các hàm tạo mạng tuyến không thay đổi.
- Playwright: chọn đủ bốn dịch vụ, một bước kiểm tra, một đơn, một QR, khôi phục yêu cầu mất phản hồi; kiểm tra riêng thêm tour từ thẻ và sửa ngày phòng. Chạy trên 375px và 1280px với backend giả lập.
- Build và lint thành công; còn cảnh báo chunk lớn và một cảnh báo regex có sẵn trong tài liệu slide, không phát sinh từ luồng thanh toán.
- Máy chủ thật: đã kiểm tra RPC và đầu thanh toán từ chối truy cập không đăng nhập (401), lịch bảo trì hoạt động. Không tạo đơn khách hoặc thực hiện chuyển khoản thật để thử.

Đã bật `trip_orders_enabled=true` trên máy chủ liên kết sau khi triển khai Edge Functions (SePay v25, VNPay v18) và hoàn tất kiểm thử. Kiểm tra cuối: lịch bảo trì hoạt động, API không đăng nhập vẫn trả 401; có 0 đơn chung và 0 biên nhận được tạo bởi quá trình triển khai. Cả 6 ca Playwright hiện tại đạt trên laptop và điện thoại; 11 kiểm tra đơn chung/giỏ đạt. Không phát sinh chuyển khoản ngân hàng thật trong kiểm thử.
