# Phủ chuyến bay Demo — 11/12/2026

Mạng FoodTrip Air Demo hỗ trợ cả 462 cặp có hướng giữa 22 sân bay đang có trong danh sách chọn. Lịch đặt được mở từ hôm nay đến 365 ngày tới, với bốn khung giờ Việt Nam: 07:30, 13:00, 19:30, 23:45; chỉ trả chuyến còn cách giờ bay trên 30 phút.

## Thay đổi

- Lưu danh sách sân bay chuẩn trong schema riêng và đối chiếu với `AIRPORTS` bằng kiểm tra schema. Chuẩn hoá mã IATA viết thường/khoảng trắng trước tìm kiếm; từ chối sân bay không hợp lệ hoặc trùng nhau.
- Chỉ tạo chuyến cho tuyến/ngày được tìm, không tạo sẵn toàn bộ 365 ngày của 462 tuyến. Ngày đã đủ lịch dùng nhánh đọc; unique key sân bay đi/đến/giờ bay ngăn trùng khi tìm đồng thời.
- Giữ nguyên ID, giá và giờ của chuyến đã tồn tại; không đụng dữ liệu ghế/vé đang giữ. Chuyến hết ghế không tự được làm đầy lại.
- Chuyến mới có thời gian và giá minh hoạ theo khoảng cách giữa sân bay. Cả máy chủ và giao diện vẫn ghi rõ Demo; không phải lịch bay hoặc giá của hãng thật.
- Giới hạn ngày trên màn hình và thông báo lỗi đồng bộ ở 365 ngày. Có ngày đến để nhận biết chuyến muộn tới hôm sau.
- Bổ sung ánh xạ đầy đủ 22 sân bay với điểm xe tương ứng khi chuyển tab, sửa Điện Biên về slug đúng và thêm bí danh Cam Ranh. Không tạo sân bay giả cho các điểm xe không có sân bay.
- Giữ nguyên đặt một chiều/khứ hồi, tự xếp ghế, giữ 15 phút, xác nhận thanh toán Demo và huỷ hoàn Demo. Không tạo QR ngân hàng hoặc giao dịch SePay cho vé máy bay.

## Kiểm chứng

- 37 kiểm tra schema/phân quyền đạt, bao gồm gọi tìm đủ 462 cặp, ngày thứ 365, mã IATA, dữ liệu cũ, giữ/trả ghế và không bán vượt sức chứa. Bài kiểm tra mạng xe hiện có cũng tiếp tục đạt.
- Kiểm tra ánh xạ chuyển tab qua tất cả 22 sân bay đạt.
- 6 kiểm tra Playwright trên 375px/1280px cho đầy đủ lựa chọn sân bay, lịch xa, bốn khung giờ, một chiều/khứ hồi, thanh toán/huỷ hoàn Demo, lỗi mạng và chuyển tab.
- `scripts/audit-flight-coverage-rollback.sql`: 475 kiểm tra đạt trên Supabase thật. Bao gồm toàn bộ cặp, một chiều, khứ hồi, giữ/trả ghế, thanh toán/hoàn Demo và không thêm bản ghi vào sổ giao dịch ngân hàng. Toàn bộ fixture rollback.
- `scripts/audit-flight-demo-live.mjs --from=CAH --to=DIN --days=360`: kiểm tra giao diện production preview thật ở 375px/1366px; đặt khứ hồi Cà Mau – Điện Biên, xác nhận Demo, tải lại, xem lịch sử và huỷ hoàn đều lưu đúng. Không gọi dịch vụ ngân hàng, không lỗi JavaScript hoặc tràn ngang. Các đơn thử đã huỷ.
- Lint và production build đạt. Còn cảnh báo regex báo cáo và kích thước chunk đã có.

Đã triển khai migration `20261212004000_flight_demo_coverage.sql` lên máy chủ liên kết. Giao diện đã build tại workspace; không triển khai hosting frontend công khai trong lần này. Ảnh và log kiểm tra trong `test-results/`, thông tin đăng nhập Demo trong file riêng bị Git bỏ qua.
