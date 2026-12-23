# Giữ thao tác đang làm khi chuyển trang — 13/12/2026

## Hành vi

- Tạo lịch trình giữ bước, điểm đến, ngày, ngân sách, số người, sở thích, khách sạn/tour đã chọn và lịch trình đã tạo. Điểm đến tự nhập và tập lựa chọn dạng Set cũng phục hồi được.
- Nút Tạo lịch trình trên thanh điều hướng tiếp tục lịch trình hiện tại. Chỉ nút Tạo lịch trình khác trong kết quả mới bắt đầu lại. Điều hướng từ tour/trợ lý được xử lý một lần, tránh áp dụng lại rồi mất phần chỉnh sửa khi Back/tải lại.
- Tìm vé giữ cả chỉnh sửa chưa bấm tìm kiếm, bộ lọc và chuyến đã chọn. Vào lại trang tìm vé không có tham số sẽ dùng lần tìm trước; liên kết có tham số rõ ràng vẫn là nguồn cho truy vấn đó.
- Xe một chiều/khứ hồi và máy bay giữ ghế, thông tin liên hệ, lựa chọn thanh toán. Khách sạn giữ phòng và thông tin người đặt; ngày được chỉ rõ trong liên kết mới có ưu tiên hơn bản nháp cũ. Tour giữ lượt khởi hành, số người và biểu mẫu giữ chỗ.
- Thanh Tiếp tục thao tác gần đây dẫn về đúng trang gần nhất, gồm cả vé/đơn đang theo dõi và trang thanh toán. Không hiển thị thanh này trong chế độ đi tham quan 3D.

## Lưu trữ và dữ liệu máy chủ

`sessionDrafts.js` lưu bản nháp trong bộ nhớ và sessionStorage của tab, tách theo tài khoản, thời hạn logic 6 giờ, tối đa 160 mục và khoảng 1,5 MB dữ liệu JSON UTF-16. Một mục quá lớn hoặc không tuần tự hoá được sẽ không lưu; đây không phải hệ thống sao lưu lâu dài. Khi trình duyệt chặn/lỗi storage, bộ nhớ trong tab vẫn giữ được thao tác khi điều hướng nhưng không bảo đảm phục hồi sau tải lại. Không giữ DOM, renderer hoặc tài nguyên WebGL của trang đã rời.

Thông tin riêng tư được xóa khi đăng xuất hoặc chuyển tài khoản. Không lưu mật khẩu, token đăng nhập, khóa API hoặc dữ liệu thẻ thanh toán. Cơ chế tìm vé cũ chỉ giữ tuyến/ngày/số khách, tách khỏi dữ liệu hành khách.

Giá, phòng trống, ghế trống và trạng thái đơn vẫn lấy lại từ máy chủ. Khôi phục ghế đã chọn không cấp quyền giữ ghế; ghế/phòng hết chỗ sẽ chặn xác nhận. Không tự đặt dịch vụ hoặc chuyển tiền khi phục hồi bản nháp.

Mã idempotency của yêu cầu đặt chỗ được giữ qua chuyển trang/tải lại. Payload xe khứ hồi/máy bay chưa nhận được kết quả được giữ để nút kiểm tra lại dùng đúng yêu cầu ban đầu. Các bản nháp checkout được dọn sau khi có đơn thành công. Trạng thái lịch trình đã lưu được giữ để quay lại không nhầm là lịch trình chưa lưu.

## Kiểm tra

- 9 kiểm thử Node: lưu/đọc bước và Set, phạm vi tài khoản, dọn checkout, đăng xuất, hết hạn, storage hỏng/bị chặn, giới hạn bộ nhớ và kiểm tra môi trường.
- 22 kiểm tra UI trên 375px/1280px: quay lại và tải lại planner, tìm vé chưa submit, ghế/thông tin máy bay, đăng xuất xóa liên hệ, đặt/huỷ hoàn xe khứ hồi và máy bay, khôi phục phản hồi thất lạc, tour atomic checkout, chọn ghế hai lượt, phòng khách sạn và lịch trình đã tạo.
- Khách sạn được kiểm tra lại riêng sau sửa việc ngày mặc định có thể ghi đè ngày nháp khi phiên đăng nhập còn tải; gồm liên kết không có ngày và liên kết mới có ngày khác.
- Lịch trình được kiểm tra lại riêng khi giữ trạng thái Đã lưu; chỉ một lệnh lưu được gửi trước/sau phục hồi.
- Oxlint các file thay đổi, production build và git diff --check qua. Các bài kiểm tra dùng backend giả lập; không đặt dịch vụ hoặc thu/hoàn tiền thật.

Bằng chứng tại các log `backups/session-drafts-*.log` (ngoài Git). Frontend được build trong workspace; không triển khai hosting hoặc push Git trong lượt này.
