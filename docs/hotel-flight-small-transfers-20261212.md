# Thanh toán thử khách sạn và máy bay — 12/12/2026

Người dùng đã xác nhận: máy bay Demo dùng QR chuyển khoản **thật** ở mức 1/1.000; khách sạn áp dụng mức này cho toàn bộ website Demo. Không phải thay đổi giá minh hoạ hay tạo vé hàng không thật.

## Khách sạn

Đơn online mới giữ `total_price` làm giá minh hoạ, lưu `transfer_total=ceil(total_price/1000)` với mức tối thiểu 1đ. Áp dụng cho tất cả khách sạn theo cấu hình riêng `private.settings.demo_hotel_transfer_divisor=1000`; thanh toán tại khách sạn không đổi. Chỉ chuyển đổi đơn cũ còn pending, chưa có giao dịch. Đơn đã trả tiền hoặc đã có biên nhận không bị giảm nghĩa vụ thanh toán/hoàn trước đó.

QR, số tiền sao chép, webhook, chính sách huỷ theo phần trăm, khách sạn từ chối phòng và đối soát đều dùng số tiền thực. Phiếu đặt phòng hiển thị tiền thực trả. Tiền nộp thiếu được trừ khỏi phần còn phải chuyển; không cho khách tự huỷ như đơn không có tiền. Nếu đơn có tiền nộp thiếu bị tác vụ hết hạn đóng lại, khoản đã nhận được ghi chờ hoàn và khách bổ sung tài khoản theo luồng hoàn hiện có.

Khoản hoàn khách sạn hoàn tất được ghi bằng `refund_status=completed`; `payment_status` có thể vẫn là paid theo mô hình hiện có, bao gồm hoàn một phần. Không đổi mô hình này sang trạng thái giả mới.

## Máy bay

Đơn mới dùng `payment_mode=bank_demo`, mã thanh toán riêng và `transfer_total=ceil(total_price/1000)` cho toàn hành trình. Có `bank_received` là tổng tiền ngân hàng thực nhận. Đơn Demo cũ đã xác nhận giả lập vẫn giữ `virtual`; các giữ chỗ cũ chưa trả tiền được chuyển sang chính sách mới. Không xuất vé hãng, không cung cấp chuyến bay thật.

- API tạo QR chỉ trả dữ liệu cho chủ vé và vé còn hạn. Không có nút xác nhận giả lập cho vé ngân hàng; gọi RPC cũ cũng không thể xác nhận vé này.
- Webhook xác thực dùng bộ xử lý giao dịch chung, khoá vé và chống trùng theo transaction ID. Nộp thiếu vẫn giữ chỗ; đủ tiền mới xác nhận tất cả ghế. Giao dịch sai tài khoản không xác nhận vé.
- Huỷ sau khi nhận tiền yêu cầu tài khoản hoàn và kiểm tra token trạng thái. Vé được huỷ/mở ghế nhưng tiền ở trạng thái chờ hoàn, không tự báo đã hoàn tiền thật.
- Quản trị xử lý khoản hoàn trong trang Đối soát, kiểm tra token của số tiền và tài khoản đã xem. Đổi tài khoản khiến thao tác cũ bị từ chối. Chỉ sau khi quản trị ghi mã giao dịch hoàn, trạng thái mới chuyển refunded/completed. Hệ thống không tự thực hiện chuyển khoản hoàn qua ngân hàng.
- Hết hạn sau khi nhận một phần tiền tạo khoản chờ hoàn; tiền về sau hết hạn không lấy lại ghế và được cộng vào khoản chờ hoàn. Giao dịch về sau khi vé đã trả tiền/đã huỷ được lưu ở danh sách cần đối chiếu hiện có, không tự xác nhận lại vé.
- Thông báo phân biệt giữ chỗ, đã nhận tiền, chờ hoàn và đã ghi nhận hoàn. Email ngân hàng ghi rõ đây là tiền thật, khác email vé ảo trước đây. Cấu hình gửi email thật vẫn chưa có, nên chưa kiểm chứng hộp thư.

## Triển khai

Đã áp dụng migrations `20261212013000_hotel_demo_small_transfers.sql`, `20261212014000_flight_demo_bank_payments.sql`, `20261212015000_flight_bank_notices.sql`. Đã triển khai `sepay-create-payment` và `send-notifications` lên Supabase liên kết; webhook hiện có gọi bộ xử lý mới trong database. Frontend build cục bộ; không triển khai hosting công khai trong lượt này.

Hai cấu hình riêng cho các đơn **mới**: `demo_hotel_transfer_divisor=1000` và `demo_flight_bank=true`. Không sửa trực tiếp migration đã chạy để thay đổi hợp đồng của các đơn đã có tiền.

## Kiểm chứng

- 62 kiểm tra Node đạt: schema/RLS, các luồng cũ, giá Demo, webhook và email. Các fixture cũ chạy với cấu hình legacy, kiểm tra riêng bật chế độ mới để xác nhận QR thật/số tiền nhỏ. Bỏ ma trận phủ tuyến xe 4.422 cặp không liên quan.
- 18 kiểm tra Playwright đạt ở 375px/1280px: khách sạn mock/ngân hàng, vé máy bay ảo cũ, QR nhỏ máy bay/khách sạn và hồi quy hoàn tour. Lượt bổ sung 8 kiểm tra đạt cho khoản hoàn máy bay của quản trị (bao gồm tài khoản đổi giữa lúc xác nhận) và hai màn hình thanh toán nhỏ. Ảnh chụp và báo cáo cục bộ nằm ngoài Git.
- `scripts/audit-hotel-flight-small-transfer-rollback.sql`: 16 tiêu chí đạt trên database thật. Khách sạn và máy bay cùng kiểm tra giá 1.920.000đ, chuyển 1.000đ + 920đ, xác nhận và hoàn đúng 1.920đ. Giao dịch tổng hợp và fixture đều rollback, không chuyển tiền thật.
- API có đăng nhập Demo thật: khách sạn 380.000đ tạo QR 380đ; máy bay 1.200.000đ tạo QR 1.200đ; tài khoản khác bị 403 khi đọc hướng dẫn chuyển khoản của vé. Phòng/ghế thử đã huỷ, không gửi tiền thật.
- Build, lint, Deno check đạt. Còn cảnh báo cũ về regex trong slide và chunk bản đồ/3D lớn.
