# Phủ tuyến nhà xe Demo — 11/12/2026

## Kết quả

Tất cả 67 điểm trong danh sách tìm vé xe được hỗ trợ bởi mạng nhà xe Demo: 4.422 cặp tuyến có hướng giữa hai điểm khác nhau. TP.HCM – Hải Phòng và chiều ngược lại đã tìm được chuyến, chọn ghế hai lượt, lưu đơn khứ hồi và tạo một QR thanh toán chung trên máy chủ thật.

Đây là các tài khoản Demo đối tác thông thường đã được chủ dự án yêu cầu trước đó, giữ nguyên luồng đặt vé và thanh toán đã có. Không thay nhà xe thật bằng tên nhà xe thật giả mạo, không tạo tài khoản/mật khẩu mới trong migration này. Giá và thời gian tuyến bổ sung là minh hoạ; tuyến qua đảo có ghi chú cần trung chuyển.

## Cách vận hành

- Migration lưu 67 điểm chuẩn (được đối chiếu với `GROUND_STOPS`) và ánh xạ tuyến trong schema riêng, không mở quyền ghi trực tiếp cho khách.
- `bus_search` bổ sung tối đa bốn chuyến Demo vào đúng ngày/tuyến khách tìm: 06:00, 12:00, 18:00, 23:45 giờ Việt Nam. Chỉ tạo trong khoảng hôm nay đến 365 ngày tới và chỉ bán trước giờ chạy ít nhất 15 phút.
- Mỗi tuyến được giao cho một nhà xe Demo đã duyệt, có tài khoản đúng mẫu, metadata Demo, vai trò chủ nhà xe và xe mẫu đủ phục vụ nhóm tối đa 10 người. Không thay quyền đối tác hoặc cấu hình thanh toán.
- Tuyến, xe, chuyến và sơ đồ ghế được lưu trong các bảng vé hiện có. Ghế được giữ/trả theo giao dịch đặt vé thông thường; dữ liệu không phải danh sách chuyến dựng ở trình duyệt.
- Có khoá theo cặp điểm và unique key tuyến/giờ để chống tạo trùng. Tìm lại ngày đã có đủ lịch đi qua nhánh chỉ đọc, không ghi lại chuyến/giá/ghế.
- Không tạo trước hàng triệu chuyến cho mọi ngày. Lịch bổ sung khi có tìm kiếm nên không cần cron rải lịch cho toàn bộ mạng.
- Không mở lại tuyến tạm dừng, xe ngừng hoạt động, chuyến đóng/huỷ hoặc nhà xe bị đình chỉ. Không tạo tuyến cho điểm không hợp lệ, hai điểm giống nhau hoặc ngày ngoài cửa sổ. Chuyến đã hết ghế không tự được làm trống.
- Giao diện giới hạn ngày đặt, giải thích phạm vi Demo và hiển thị ngày đến cho chuyến qua đêm. Khứ hồi vẫn yêu cầu chuyến về sau khi lượt đi đến nơi.

## Kiểm chứng

- `node --test test/fullSchemaPermissions.test.js test/busDemoNetwork.test.js`: 37 kiểm tra đạt. Bài kiểm tra phủ tuyến gọi tìm kiếm đủ cả 4.422 cặp, kiểm tra ID ổn định, trừ ghế trong DB và không tự mở lại dữ liệu đã dừng. Toàn bộ ma trận chỉ tồn tại trong DB kiểm thử cục bộ.
- `scripts/audit-bus-coverage-rollback.sql`: 140 kiểm tra đạt trên máy chủ thật, gồm hai chiều giữa TP.HCM và mọi điểm còn lại, giữ ghế, chống trùng, tôn trọng đóng chuyến/tạm dừng tuyến. Giao dịch rollback toàn bộ dữ liệu thử.
- `scripts/audit-bus-coverage-live.mjs`: kiểm tra giao diện production preview ở 375px/1366px với tài khoản Demo. Mỗi màn hình có bốn chuyến mỗi lượt, hai sơ đồ ghế, một đơn khứ hồi và một QR; huỷ đơn giải phóng ghế, không lỗi JavaScript/tràn ngang. Không chuyển tiền ngân hàng.
- 12 kiểm tra Playwright đạt cho bố cục tìm vé và luồng khứ hồi trên 375px/1280px; lint và production build đạt. Còn cảnh báo regex báo cáo và kích thước chunk có sẵn.
- Đã triển khai migration `20261212003000_bus_demo_coverage.sql` trên Supabase liên kết. Giao diện tại workspace đã build; lần này không triển khai lên hosting frontend công khai.

Các script gọi máy chủ yêu cầu `--run`, project đúng và thông tin tài khoản Demo từ file riêng bị Git bỏ qua. Bằng chứng và ảnh kiểm thử nằm trong `test-results/`.
