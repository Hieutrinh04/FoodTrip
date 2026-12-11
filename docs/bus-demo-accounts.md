# Tài khoản nhà xe Demo vận hành thông thường

Ngày 11/12/2026, theo yêu cầu tạo nhiều nhà xe trước, FoodTrip đã được khởi tạo 12 tài khoản chủ nhà xe Demo trong Supabase đang cấu hình. Đây là tài khoản đối tác thông thường: `is_simulated=false`, có quyền owner theo nhà xe, bật cả trả trực tiếp và QR chuyển khoản thật. Không sử dụng bước xác nhận thanh toán giả lập. Tên tài khoản và tên nhà xe đều có chữ Demo.

| Tài khoản | Nhà xe |
| --- | --- |
| Demo 01 | Bắc Sơn |
| Demo 02 | Mây Trắng |
| Demo 03 | Vịnh Xanh |
| Demo 04 | Đông Bắc |
| Demo 05 | Duyên Hải |
| Demo 06 | Miền Di Sản |
| Demo 07 | Cao Nguyên |
| Demo 08 | Biển Ngọc |
| Demo 09 | Đông Nam |
| Demo 10 | Miền Tây |
| Demo 11 | Sông Hậu |
| Demo 12 | Phố Biển |

Mỗi nhà xe có hai cặp tuyến hai chiều, bốn xe với sơ đồ ghế riêng và lịch chạy 07:00, 17:00 đến ngày thứ 30. Tổng cộng: 48 xe, 48 tuyến một chiều, 2.928 chuyến sắp chạy tại thời điểm kiểm tra. Các tuyến có những điểm đi/đến được hỗ trợ sẵn bởi bộ tìm chuyến.

Thông tin đăng nhập được lưu riêng trong `backups/bus-demo-logins-20261211.csv` và kết quả gốc `backups/bus-demo-accounts-20261211.json`. Thư mục này đã bị loại khỏi Git. Mỗi tài khoản có mật khẩu ngẫu nhiên riêng, không có mật khẩu mặc định chung trong mã nguồn. Các địa chỉ email dùng miền ví dụ, không gửi email đến nhà xe thật.

## Khởi tạo và bổ sung lịch

`scripts/bus-demo-network.mjs` tạo SQL theo cùng các mẫu sơ đồ ghế và RPC quản lý xe/tuyến/lịch chạy của đối tác. File SQL không chứa mật khẩu cố định: mật khẩu mới được sinh tại máy chủ và chỉ trả trong kết quả khởi tạo. Khởi tạo là thao tác quản trị, không có RPC công khai cho người dùng tự tạo hàng loạt tài khoản.

```powershell
node scripts/bus-demo-network.mjs --sql test-results/provision-bus-demo.sql
supabase db query --linked --file test-results/provision-bus-demo.sql > backups/bus-demo-new-run.json
```

Mỗi lần chạy nên dùng file kết quả riêng để giữ thông tin đăng nhập ban đầu. Chạy lại không đặt lại mật khẩu, không thay quyền, không nhân đôi lịch chạy và không sửa giá/ghế của chuyến đã tồn tại. Tài khoản trùng email nhưng không thuộc bộ Demo sẽ khiến transaction bị dừng. Nhà xe đã tạm khoá và tuyến/xe đã ngừng hoạt động không được tự mở lại. Không có cron riêng cho bộ tài khoản này; chủ xe có thể quản lý lịch chạy trong portal thông thường hoặc quản trị viên chạy lại công cụ để bổ sung lịch.

Ba nhà xe giả lập cũ vẫn được giữ để bảo toàn dữ liệu trước đó, có nhãn và luồng riêng. Bộ 12 tài khoản mới xuất hiện cùng các nhà xe thông thường trong danh mục, mỗi nhà xe có trang thương hiệu, lịch chạy và kho ghế riêng.

## Kiểm chứng

- Đăng nhập thành công cả 12 tài khoản, mỗi tài khoản có owner role đúng nhà xe, bật cả hai cách thanh toán.
- Tài khoản nhà xe thứ nhất không được mở dữ liệu vận hành của nhà xe thứ hai.
- Một vé online được tạo bằng tài khoản thật qua API bình thường và lưu vào database với `is_simulated=false`.
- Edge Function trả QR chuyển khoản thật, đúng số tiền của vé. Không thực hiện chuyển tiền ngân hàng.
- Vé kiểm tra đã được huỷ để giải phóng ghế; bản ghi huỷ được giữ trong lịch sử bình thường.
- Chạy lại công cụ vẫn giữ cùng 12 tài khoản/nhà xe, không trả mật khẩu mới.
- 19 kiểm thử danh mục tuyến, sơ đồ ghế và liên kết tìm chuyến đạt; lint công cụ và production build đạt.

Không ghi mật khẩu hoặc token đăng nhập vào tài liệu/Git. Các thay đổi giao diện trong workspace vẫn cần quy trình push/deploy frontend riêng.
