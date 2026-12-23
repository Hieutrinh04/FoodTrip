# Điểm xuất phát dùng chung với tìm vé — 13/12/2026

- `planner:originId` là lựa chọn dùng chung ở bước thời gian/ngân sách, phần vé trước khi tạo lịch trình và lịch trình đã tạo.
- Phần vé hiển thị tuyến đã lưu. Ô chọn chỉ mở khi khách bấm **Đổi điểm đi**. Lựa chọn này cập nhật lại cùng bản nháp của bước thời gian/ngân sách.
- Nếu chọn đang ở gần điểm đến, giữ nguyên lựa chọn và không mở liên kết tìm vé trống dùng lại tuyến cũ.
- Liên kết đặt vé truyền điểm đi/đến, ngày đi/về, số khách và `source=planner`. Đổi tab xe/máy bay giữ hành trình này thay vì ưu tiên lịch sử tìm kiếm không liên quan.
- `resetPlannerTicketDraft` chỉ xoá các ô tìm kiếm cũ cho tuyến tương ứng khi bấm mở từ lịch trình/đổi loại vé. Không xoá ghế, thông tin hành khách hay yêu cầu đang cần khôi phục. Tải lại màn hình tìm vé vẫn giữ các sửa đổi đang nhập; tự bấm tìm kiếm là một lựa chọn tìm kiếm mới của khách.

Kiểm chứng: 15 kiểm thử logic tuyến và chuyển loại vé trong `backups/planner-origin-unit.log`; UI 375/1280 px trong `backups/planner-origin-navigation-ui.log`, `backups/planner-origin-final-ui.log`. Các ca gần điểm đến/cùng thành phố và đổi điểm đi được kiểm tra trong `plannerTickets.spec.js`. Build/lint: `backups/planner-origin-final-build.log`, `backups/planner-origin-final-lint.log`. Backend UI được giả lập; không đặt vé hoặc thu tiền thật.
