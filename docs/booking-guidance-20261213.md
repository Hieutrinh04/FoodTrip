# Đồng bộ hướng dẫn đặt dịch vụ — 13/12/2026

## Vấn đề và thay đổi

Vé xe khứ hồi từng đặt danh sách lượt về sau toàn bộ kết quả lượt đi. Bấm chọn nhà xe chỉ đổi trạng thái thẻ, nên khách khó tìm bước chọn chuyến về và chọn ghế.

- Hiển thị một lượt tại một thời điểm. Chọn lượt đi đưa tiêu điểm tới lượt về; chọn đủ hai chuyến đưa về khung tóm tắt với nút **Chọn ghế hai lượt**.
- Có nút đổi từng chuyến, giữ lượt đi khi sửa ngày về, hướng dẫn đổi ngày khi lượt về khởi hành trước giờ đến của lượt đi.
- Giải thích vì sao chuyến không thể ghép: giờ về, thanh toán QR, chế độ thật/Demo, số ghế.
- Khi sửa điều kiện tìm kiếm nhưng chưa áp dụng, chặn đặt kết quả cũ và có nút cập nhật tìm kiếm. Áp dụng cho xe và máy bay.
- Bản đồ ghế có nút tiếp tục sang ghế lượt về hoặc thông tin khách. Khách sạn chọn phòng đưa tới thông tin lưu trú. Các trang dùng chung thanh tiến trình.
- Các nút thêm giỏ có liên kết kiểm tra giỏ ngay bên dưới; khách có thể thêm dịch vụ trước bước xác nhận đơn và thanh toán chung.

## Phạm vi

Thay đổi giao diện và kiểm tra ghép chuyến phía trình duyệt. Quyền đặt, tồn chỗ, số tiền thanh toán và huỷ hoàn vẫn do máy chủ kiểm tra. Không thay đổi cơ chế thu tiền, không tạo giao dịch ngân hàng thật trong kiểm thử. Máy bay vẫn là Demo.

## Kiểm chứng

Kết quả kiểm thử được lưu tại `backups/booking-guidance-unit.log`, `backups/booking-guidance-ui.log` và `backups/booking-guidance-regression.log`. UI dùng backend giả lập, hai cỡ màn hình 375 và 1280 px. Có kiểm tra luồng khứ hồi đến ghế/thanh toán/huỷ, nhiều kết quả lượt đi, ngày về không hợp lệ, giữ lựa chọn, hướng dẫn nhập khách và giỏ chung bốn dịch vụ. Ảnh giao diện: `test-results/bus-guided-next-375.png`, `test-results/bus-guided-next-1280.png`.

Kết quả: 6 kiểm thử Node đạt; 16 lượt UI cơ bản và 12 lượt UI hồi quy đạt (375/1280 px). Build production thành công; lint không có lỗi mới, còn một cảnh báo có sẵn trong mã tạo slide báo cáo.
