# Kết thúc phiên thao tác — 13/12/2026

Hai nút xoá trên thanh hoạt động và giỏ chung cùng kết thúc phiên thao tác của tài khoản hiện tại: xoá bản nháp lịch trình, tìm kiếm và lựa chọn dịch vụ, thông tin nhập trong giỏ; xoá bộ nhớ tìm vé xe/máy bay; dọn trạng thái giỏ trong React và chuyển về `/` bằng replace.

`discardBookingSession` trong `src/lib/endBookingSession.js` chỉ chọn các namespace bản nháp đặt dịch vụ của chủ tài khoản. Không đụng dữ liệu tài khoản khác, token đăng nhập, đơn đã lưu trên máy chủ hoặc bản nháp thông tin nhận hoàn của đơn đã đặt.

Nếu còn payload đặt chỗ đang chờ xác minh (`trip-cart:pending`, `flight-search:…:pendingRequest`, `bus-roundtrip:…:pending`), reset bị chặn trước mọi thay đổi để giữ yêu cầu khôi phục nguyên vẹn.

Thanh thao tác cũng hiện ở màn hình đang làm. **Tạm rời phiên** về trang chủ và giữ bản nháp; **Xoá phiên** kết thúc và dọn bản nháp. Khi quay lại trang tạo lịch trình sau khi xoá, bắt đầu ở bước chọn điểm đến.

Kiểm chứng: `backups/end-session-unit.log` (8 kiểm thử Node), `backups/end-session-ui.log` (6 lượt UI), `backups/end-session-active-ui.log` (tiếp tục phiên và xoá phiên ngay trong màn hình đang làm, 375/1280 px). UI dùng backend giả lập, không tạo giao dịch ngân hàng thật. Build và lint: `backups/end-session-final-build.log`, `backups/end-session-lint.log`.
