# Thanh toán nhỏ cho nhà xe Demo — 12/12/2026

Giá minh hoạ giữ nguyên. Vé online của các tài khoản nhà xe Demo đã tạo sẵn chỉ yêu cầu chuyển khoản thật bằng 1/1.000 giá vé, làm tròn lên tới đồng theo từng vé; đơn khứ hồi cộng mức thanh toán của hai vé. Ví dụ mỗi lượt 960.000đ: tổng minh hoạ 1.920.000đ, chuyển khoản 1.920đ. Tên trường lưu mức thực chuyển là `transfer_total`; không thay số tiền giao dịch ngân hàng bằng giá minh hoạ.

Chính sách chỉ áp dụng cho nhà xe được duyệt, không thuộc đội xe giả lập, do tài khoản `bus-demo-NN@foodtrip.example.test` có metadata `foodtrip_bus_demo` quản lý. Đội xe giả lập vẫn không nhận chuyển khoản. Nhà xe thường, vé trả trực tiếp, máy bay, tour và khách sạn không đổi. Không ghép vé Demo thanh toán nhỏ với vé xe thường vào một đơn khứ hồi.

- Chốt mức thanh toán vào vé khi đặt, và vào đơn khi ghép hai lượt. Chỉ cập nhật vé cũ chưa thanh toán, chưa có bất kỳ biên nhận nào, còn giữ chỗ hoặc hết hạn; không gia hạn giữ ghế. Vé đã trả tiền hoặc đã có giao dịch giữ nguyên nghĩa vụ thanh toán/hoàn cũ.
- QR, số tiền sao chép và hướng dẫn chuyển khoản lấy mức thực chuyển trên máy chủ. Đã nhận một phần thì yêu cầu phần còn thiếu. Webhook đối chiếu cùng mức thực chuyển; không xác nhận chỉ bằng giá ở trình duyệt.
- Huỷ từ khách và nhà xe đều tính hoàn theo mức thực chuyển. Đối soát cũng dùng số tiền thực, không trả hoa hồng/tiền đối soát theo giá minh hoạ lớn hơn 1.000 lần. Biên nhận giữ đúng số tiền ngân hàng gửi, gửi lại webhook không nhân đôi.
- Vé hiển thị rõ giá minh hoạ, mức thanh toán thử và việc đây vẫn là chuyển khoản tiền thật. Số tiền hoàn thực tế hiển thị riêng với tổng giá minh hoạ.

Đã triển khai migration `20261212012000_demo_bus_small_transfers.sql` và `sepay-create-payment` lên Supabase liên kết. Đơn trong ảnh người dùng cung cấp đã được đối chiếu: `total_price=1920000`, `transfer_total=1920`.

Kiểm chứng: 42 kiểm tra Node đạt (schema/RLS, luồng cũ, thanh toán nhỏ, huỷ/hoàn, helper tính số dư; bỏ ma trận phủ tuyến xe không liên quan); 20 Playwright đạt trên 375px/1280px (vé thường/giả lập và vé thanh toán nhỏ một chiều/khứ hồi); build, lint, Deno check đạt. Còn cảnh báo cũ về regex trong slide và kích thước chunk 3D/bản đồ.

`scripts/audit-demo-bus-small-transfer-rollback.sql` đạt 10 tiêu chí trên máy chủ thật: giá 1.920.000đ, ghi nhận 1.000đ + 920đ, xác nhận hai lượt, chống trùng, huỷ/hoàn đúng 1.920đ. Biên nhận trong kiểm tra là dữ liệu tổng hợp, toàn bộ hoàn tác; không chuyển tiền thật. Kiểm tra API có đăng nhập Demo riêng cho vé 280.000đ: QR yêu cầu 280đ, sau đó huỷ vé thử và giải phóng ghế. Chưa thực hiện giao dịch ngân hàng thật.
