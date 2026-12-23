# Kiểm tra luồng tạo lịch trình — 13/12/2026

## Phạm vi

Rà soát từ chọn điểm đến có sẵn/tìm điểm đến khác và điền yêu cầu tự động, ngày đi/ngân sách/số người, tour, khách sạn đối tác, sở thích/phương tiện, tìm vé xe/máy bay, tạo/chỉnh lịch trình đến lưu, chia sẻ, xuất Excel, tiếp tục phiên và xoá phiên. Kiểm tra các nhánh giỏ chung và đặt tour trực tiếp liên quan đến lịch trình.

## Các lỗi đã sửa

1. Chặn ngày khởi hành trống, không hợp lệ hoặc trong quá khứ trước khi chuyển bước/tạo lịch trình; tính ngày theo Việt Nam. Bổ sung tên truy cập cho thanh ngân sách và trạng thái chọn điểm đến. Chuyển bước đưa tiêu điểm về nội dung bước mới.
2. Bỏ qua kết quả tìm điểm đến/điền tự động/khách sạn đã lỗi thời khi người dùng thay đổi lựa chọn hoặc rời bước. Xoá khách sạn cũ khi đổi điểm đến; bỏ qua lúc đang tải sẽ không mang lựa chọn cũ sang lịch trình mới.
3. Khi sửa địa điểm hoặc điểm xuất phát của lịch trình đã lưu, bật lại nút lưu. Lưu sửa cập nhật cùng ID, có điều kiện chủ sở hữu; giữ link và quyền chia sẻ hiện có. Chặn thao tác lưu/chia sẻ/mở hành trình chung đồng thời.
4. Thay địa điểm có trạng thái lỗi và có thể thử lại; chặn nhiều thao tác thay đồng thời và không áp dụng kết quả sau khi phần lịch trình đã bị đóng.
5. Giữ điểm xuất phát trong dữ liệu lưu khi ngày đầu không có điểm tự do, kể cả lịch trình chỉ có tour.
6. Tour đã chọn được đối chiếu với danh sách vừa tải: giá, ngày, số chỗ và trùng giờ. Cập nhật giá hoặc bỏ lựa chọn không còn phù hợp, kèm thông báo; ngân sách còn lại đồng bộ theo các tour hợp lệ.

## Kết quả

- 49 kiểm thử logic lưu/chia sẻ, dữ liệu lịch trình, tour, ngân sách, ngày ở, tuyến vé và xuất Excel đạt: `backups/planner-flow-audit-unit.log`.
- 13 kiểm thử đọc yêu cầu tạo lịch trình đạt: `backups/planner-quick-fill-unit.log`.
- 32 lượt UI luồng hiện có trên 375/1280 px đạt: `backups/planner-flow-audit-ui.log`.
- 8 lượt UI hồi quy ngày sai, chỉnh/lưu/chia sẻ/xuất Excel và kết quả khách sạn trả chậm đạt: `backups/planner-flow-regression-ui.log`.
- 6 lượt UI cập nhật tour, đặt tour trực tiếp và giỏ chung đạt: `backups/planner-tour-refresh-ui.log`.
- Build production thành công: `backups/planner-audit-final-build.log`. Lint không có lỗi mới, còn cảnh báo có sẵn trong mã tạo slide báo cáo.

Các kiểm thử UI dùng backend giả lập. Không tạo đơn khách hàng, chuyển tiền hoặc gửi email thật. Không dùng kết quả này để khẳng định tốc độ API/bản đồ ngoài môi trường kiểm thử hay khả năng xuất vé hãng. Không có thay đổi schema/migration hoặc triển khai máy chủ trong đợt này.
