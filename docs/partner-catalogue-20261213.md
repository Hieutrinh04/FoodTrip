# Ảnh lưu trú và danh mục đối tác — 13/12/2026

Đã thay ảnh thành phố/địa danh dùng chung của 57 cơ sở Demo bằng 57 ảnh lưu trú riêng biệt. Ảnh được lưu tại `public/media/stays/`, tải từ máy chủ website, có nhãn minh họa Demo và ghi công tác giả/giấy phép. Đây là ảnh minh họa cho cơ sở giả lập, không phải bằng chứng về khách sạn hay quan hệ hợp tác thật. Ảnh riêng do đối tác cung cấp được ưu tiên.

Danh sách chọn khách sạn trong lịch trình chỉ lấy từ RPC danh mục đối tác. Không đưa khách sạn từ nhà cung cấp tìm kiếm ngoài vào danh sách đặt phòng; bỏ liên kết đặt qua Agoda/Traveloka trên thẻ và trang đặt phòng. Khi vào lại bước chọn khách sạn, kiểm tra lại danh mục và loại lựa chọn không còn đủ điều kiện.

Máy chủ dùng chung điều kiện: cơ sở đang hoạt động, bật tồn phòng, có chủ quản lý và có loại phòng đang mở bán. Áp dụng cho danh sách quanh điểm đến, thông tin khách sạn, báo phòng và đặt phòng mới. Không đổi giá, thanh toán, huỷ hoàn hay dữ liệu đơn cũ. Yêu cầu đặt lại cùng mã vẫn trả đơn đã có.

Đã áp dụng riêng migration `20261213090000_partner_booking_catalogue.sql` lên Supabase đang liên kết và ghi nhận phiên bản; không đẩy các migration chưa liên quan. Bản sao dữ liệu ảnh/hàm trước thay đổi nằm trong thư mục `backups/` bị Git bỏ qua.

Kiểm tra máy chủ sau cập nhật: 57 cơ sở đủ điều kiện; 57 gallery Demo mới; tìm quanh Hội An có 7 cơ sở với 7 ảnh khác nhau; không có kết quả vi phạm điều kiện đối tác. Hàm danh mục tour và tìm vé xe hiện yêu cầu nhà cung cấp approved. Vé máy bay vẫn thuộc hệ thống FoodTrip Air Demo, không đại diện vé thật của hãng hàng không.

Kiểm thử: 48 kiểm tra schema hiện có đạt; kiểm tra bổ sung trường hợp thiếu chủ quản lý/tắt cơ sở/tắt tồn phòng/tắt loại phòng đạt. Kiểm tra ảnh, ghi công và ngân sách bằng Node; giao diện chọn khách sạn, quay lại phiên và tồn phòng trên 375px/1280px bằng Playwright với backend giả lập. Không thực hiện giao dịch tiền thật hay tạo đơn khách hàng để thử.

Tái kiểm tra ảnh đã duyệt: `node scripts/prepare-demo-stay-photos.mjs`. Script chỉ xác minh/khôi phục đúng ảnh và hash trong manifest đã duyệt, không tự chọn lại ảnh khác.
