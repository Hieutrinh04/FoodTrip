# Khôi phục hiển thị tour — 11/12/2026

Người dùng báo mất toàn bộ tour. Kiểm tra Supabase đang cấu hình cho website cho thấy vẫn có 57 tour, 23 đơn vị tổ chức và 423 lịch khởi hành. Lịch cuối cùng bắt đầu ngày 09/12/2026; không có lịch tương lai. `tour_catalog` và `community_tour_feed` trước đó chỉ trả tour còn lịch tương lai, nên trang chủ/khám phá/lịch trình/cộng đồng đều có thể trông như mất nội dung.

Đã sao lưu dữ liệu tour/lịch/đơn vị và định nghĩa catalogue vào file riêng trong `backups/` (không đưa lên Git). So sánh toàn bộ từng hàng trước/sau xác nhận 57 tour, 423 lịch và 23 đơn vị giữ nguyên hoàn toàn; không thay ngày, giá, ảnh, nội dung hoặc trạng thái các hàng này.

Migration `20261211210000_tour_directory.sql` đã triển khai. `tour_directory` cung cấp thông tin công khai của tour đã công bố thuộc nhà tổ chức được duyệt, kể cả khi chưa có lịch mới. Danh mục hiển thị gộp thông tin này với kho chuyến mở bán hiện có; mỗi tour chỉ một thẻ. Tour hết lịch ghi rõ đang chờ lịch mới, vẫn xem được chương trình/ảnh/chính sách và đường dẫn chi tiết cũ. Kết quả tìm kiếm, trang chủ, trang thành phố, bước chọn tour trong lịch trình và bài tour cộng đồng đều giữ nội dung. Tour ẩn/nhà tổ chức chưa duyệt vẫn không công khai.

`tour_catalog`, kiểm tra chỗ, thanh toán và API đặt tour giữ nguyên điều kiện lịch tương lai. Không tự tạo lịch mới hoặc mở bán lại chuyến đã hết hạn. Nhà tổ chức cần bổ sung lịch thật trong cổng quản lý để nhận đặt chỗ; tour không có lịch mới không có giá bán/ghế giả.

Xác minh: 45 ca unit/schema và 6 ca UI ở 375px/1280px đạt; lint/build production/diff check đạt (lint còn cảnh báo regex có sẵn ngoài phạm vi tour). Trình duyệt production preview kết nối Supabase thật tại 375px/1366px đã xác nhận trang chủ có tour trở lại, chi tiết giữ nguyên, không mở form giữ chỗ khi hết lịch, không lỗi JavaScript/tràn ngang. API khách chưa đăng nhập trả đủ 57 tour; trang đầu cộng đồng trả 30 tour và tiếp tục dùng phân trang cũ. Toàn bộ dữ liệu gốc trước/sau khớp từng hàng.

Bằng chứng local trong `test-results/tour-recovery-*`. Frontend đã kiểm tra qua local dev/production preview; không có thao tác triển khai hosting frontend công khai trong đợt này.
