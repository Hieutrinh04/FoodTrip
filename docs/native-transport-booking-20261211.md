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

Xe khách có Một chiều/Khứ hồi và ngày về. Tìm khứ hồi hiển thị hai chiều với kết quả/lỗi riêng, dùng chung sắp xếp và lọc. Chọn một chuyến mỗi chiều rồi bấm **Chọn ghế hai lượt** để vào `/bus/roundtrip?out=...&back=...&people=...`. Có hai sơ đồ ghế độc lập; cần chọn đủ số khách ở cả hai. Chuyến về phải khởi hành sau khi chuyến đi đến nơi; cả hai hỗ trợ QR và cùng chế độ thật/giả lập.

Khứ hồi mới là **một đơn thanh toán chung**, thay cho hai lần đặt vé độc lập. Migration `20261211190000_bus_roundtrip_orders.sql` và Edge `sepay-create-payment` đã triển khai lên Supabase. `bus_reserve_roundtrip` kiểm tra giá, giữ ghế và tạo hai vé thành phần trong một giao dịch; nếu một lượt hết ghế, không giữ lượt còn lại. Request key của đơn được khoá để gửi lại không tạo thêm đơn; key của hai vé thành phần do máy chủ tạo. Hai vé giữ cùng hạn 15 phút và liên kết `bus_roundtrip_orders`.

Trang `/bus/roundtrip/ticket/:orderId` có một mã đơn, tổng hai lượt và một QR/nội dung chuyển khoản. Edge chặn QR riêng của vé thành phần. Một receipt thuộc đơn chung; khi nhận đủ tiền, processor xác nhận cả hai vé đồng thời. Tiền thiếu/receipt trùng được xử lý lặp an toàn. Với tiền về sau hết hạn, chỉ lấy lại ghế nếu cả hai lượt còn trống và chưa khởi hành; xung đột một ghế không xác nhận lượt kia. Tiền ghi mã vé thành phần hoặc đến cho đơn không còn hợp lệ được lưu để quản trị đối chiếu, không tự xác nhận nửa đơn. Luồng thu tiền của phòng/tour/vé xe một chiều được giữ nguyên.

Lịch sử khách chỉ hiển thị một đơn khứ hồi; liên kết vé thành phần chuyển về đơn chung. Nhà xe vẫn có vé/ghế/khách riêng ở từng manifest, doanh thu và đối soát theo giá từng lượt. Huỷ đơn áp dụng chính sách từng vé còn đủ điều kiện, cộng tiền hoàn thành một yêu cầu; lượt đã khởi hành/lên xe không bị huỷ. Admin thấy một khoản hoàn chung và nhập một tham chiếu chuyển khoản; không xử lý trùng qua hàng đợi vé đơn. Thao tác admin này ghi nhận khoản hoàn đã chuyển, không tự thực hiện chuyển tiền ngân hàng. Hai lượt giả lập được xác nhận/hoàn giả lập cùng nhau và không vào sổ giao dịch thật.

Kiểm tra riêng cho khứ hồi gộp: toàn bộ 31 ca schema đạt (gồm luồng tiền chung, quyền riêng tư, huỷ/hoàn, hết hạn, xung đột ghế và cách ly giả lập); 24 ca UI tìm/chọn/đặt vé ở 375px/1280px đạt. Audit SQL máy chủ thật có 14 kiểm tra đạt, toàn bộ fixture/receipt được ROLLBACK. Audit trình duyệt production preview kết nối máy chủ thật ở 375px/1366px đã chọn hai sơ đồ, kiểm tra một QR đúng tổng, chặn QR con/đọc vé người khác, hai manifest, tải lại, huỷ và giải phóng ghế, lịch sử một đơn. Kiểm tra đồng thời hai khách giữ cùng cặp ghế chỉ tạo một đơn thắng và giữ đủ hai lượt. Hậu kiểm DB có 0 lệch tổng tiền, 0 liên kết thiếu vé thành phần, 0 ghế còn giữ bởi vé huỷ/hết hạn và 0 receipt thử còn lại sau rollback. Không thực hiện chuyển khoản thật.

Nhóm hồi quy riêng có 54 ca UI đạt cho đồng bộ vé, quản lý nhà xe, đối chiếu tiền, máy bay và lịch trình; thêm 13 ca unit vé xe/SePay đạt. Sau cập nhật cuối, 8 ca UI khứ hồi/đối chiếu/hoàn chung được chạy lại và đạt; tổng cộng 80 ca UI riêng biệt đã kiểm tra cho thay đổi này. Lint, build production và diff check đạt (lint còn một cảnh báo regex có sẵn trong báo cáo thuyết trình, ngoài phạm vi vé xe).

Chạy lại audit khứ hồi (preview production local ở cổng 4187; chỉ tài khoản Demo):

```powershell
node scripts/audit-bus-roundtrip-live.mjs --run --project=bnxqxraqmyemxfdunhar --credentials=backups/bus-demo-accounts-20261211.json
npx supabase db query --linked --file scripts/audit-bus-roundtrip-rollback.sql --output json
```

Kết quả và ảnh local nằm trong `test-results/bus-roundtrip-*`. Audit UI tự huỷ các đơn tạo ra; audit SQL dùng ROLLBACK. Các vé khứ hồi kiểu cũ đã đặt độc lập vẫn giữ điều kiện riêng từng vé, không tự gộp các giao dịch quá khứ.

Đây là luồng máy bay Demo hoàn chỉnh trong ứng dụng. Chưa có nguồn tồn chỗ hãng thật, PNR hãng, vé điện tử thật hoặc quyền xuất vé. Cổng thanh toán thật của xe khách không được áp dụng cho máy bay Demo. Frontend đã kiểm tra qua preview local; chưa xác minh hosting công khai.

## Gia cố đồng bộ khứ hồi sau kiểm tra tiếp

Đã áp dụng `20261211200000_bus_roundtrip_sync_guards.sql` và `20261211201000_bus_roundtrip_refund_accounts.sql` lên Supabase. Frontend phải dùng phiên bản tương ứng: các RPC huỷ/đánh dấu hoàn cũ đã bị thu hồi quyền API để không bỏ qua kiểm tra mới.

- Mất phản hồi sau giữ ghế: tra đơn bằng request key thuộc đúng tài khoản. Nếu cả truy vấn đối chiếu cũng mất kết nối, giữ nguyên yêu cầu và khoá sửa sơ đồ/thông tin cho đến khi kiểm tra lại; retry dùng đúng key và các ghế ban đầu. Không tự xoá ghế vừa giữ của chính khách khi polling cập nhật sơ đồ.
- Huỷ dùng `bus_cancel_roundtrip_checked` với dấu kiểm tra của báo giá. Máy chủ khoá đơn/hai vé, tính lại điều kiện huỷ, trạng thái trả tiền, số lượt và tiền hoàn. Tiền về hoặc hết hạn hoàn sau khi mở form sẽ yêu cầu xem lại. Lý do và tài khoản đã nhập vẫn được giữ khi tải báo giá mới.
- Admin dùng `admin_complete_bus_roundtrip_refund_checked` với dấu kiểm tra của danh sách vé đang chờ hoàn, số tiền và tài khoản nhận. Huỷ thêm một lượt hoặc sửa tài khoản trong lúc dialog đang mở sẽ bị từ chối và tải lại. Retry sau khi đã ghi nhận hoàn không sửa tham chiếu giao dịch ban đầu.
- Huỷ hai lượt ở hai thời điểm khác nhau vẫn đồng bộ một tài khoản nhận cho các khoản còn chờ hoàn. Dữ liệu cũ có tài khoản lệch nhau được nhận diện và mở form sửa. Khách có thể đổi tài khoản khi đang chờ; admin cần xem lại khoản hoàn sau thay đổi.
- Manifest nhà xe hiển thị mã đơn chung, cùng mã với khách; vẫn giữ mã nội bộ và số tiền của từng vé thành phần. Manifest dọn giữ ghế hết hạn trước khi trả kết quả.
- Trang admin tự cập nhật khi quay lại tab/có mạng, polling khi hiển thị; lỗi refresh giữ dữ liệu đã tải và có nút thử lại, đồng thời khoá xác nhận hoàn từ danh sách lỗi. Trang khách ẩn QR khi chưa cập nhật được trạng thái đơn.

Xác minh bổ sung: 58 ca UI riêng biệt ở 375px/1280px đạt (nhóm đầu 26 ca; nhóm chốt 46 ca có các ca chạy lại), lint/build/diff check đạt; lint còn cảnh báo regex có sẵn ngoài phạm vi vé xe. 31 ca schema đạt, gồm đổi trạng thái thanh toán, thay đổi mức hoàn, quyền tra request key, chặn endpoint cũ và tài khoản lệch. Audit SQL máy chủ thật đạt 22 kiểm tra, gồm nhà xe huỷ một lượt rồi khách huỷ lượt còn lại, đổi tài khoản, từ chối xác nhận cũ và chống ghi đè tham chiếu hoàn khi retry; toàn bộ được ROLLBACK. Audit trình duyệt ở 375px/1366px kết nối Supabase thật đã qua, tất cả đơn Demo được huỷ/nhả ghế. Hậu kiểm có 0 lệch tổng tiền/liên kết hai vé, 0 ghế của vé huỷ/hết hạn và 0 receipt SQL thử còn lại. Không thực hiện chuyển khoản ngân hàng thật hoặc triển khai hosting frontend công khai trong đợt kiểm tra này.

Bằng chứng local: `test-results/bus-roundtrip-sync-schema.log`, `bus-roundtrip-sync-ui.log`, `bus-roundtrip-sync-final-ui.log`, `bus-roundtrip-sync-server.json`, `bus-roundtrip-sync-live.log`, `bus-roundtrip-sync-integrity.json`.
