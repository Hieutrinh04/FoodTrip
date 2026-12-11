# Kiểm tra đồng bộ luồng nhà xe và đặt vé — 11/12/2026

Kết luận: luồng chính đã kết nối xuyên suốt giữa bản build frontend trong workspace và Supabase thật, nhưng chưa đồng bộ hoàn toàn trong các tình huống cập nhật trạng thái, lỗi mạng và điều hướng lịch sử. Chưa xác minh được website công khai đang dùng cùng phiên bản frontend.

Cập nhật sau kiểm tra: các lỗi giao diện bên dưới đã được xử lý trong [bản sửa đồng bộ](bus-sync-fixes-20261211.md). Phần phát hành công khai vẫn cần xác định dự án hosting. Nội dung dưới đây giữ lại kết quả trước khi sửa.

## Đã kiểm chứng

| Phạm vi | Kết quả |
| --- | --- |
| Migration local và remote | Khớp đến `20261211110000_bus_partner_network.sql` |
| Nhà xe Demo | 12 tài khoản, 12 quan hệ owner, 12 hồ sơ hợp tác, 12 nhà xe được duyệt với hai cách thanh toán |
| Đội xe và tuyến | 48 xe hoạt động, 48 tuyến công khai |
| Tính nhất quán ghế | Không có ghế đang chiếm thuộc vé đã huỷ/hết hạn; không có lệch số ghế giữa vé held/confirmed và bảng giữ ghế |
| Kiểm thử nghiệp vụ/phân quyền/danh mục | 62 kiểm thử liên quan đạt |
| Kiểm thử giao diện bằng mock | 22 kiểm thử trên 375px/1280px đạt |
| Bản build production + Supabase thật | Luồng trực tiếp đạt ở 375px/1366px, không có lỗi JavaScript hoặc tràn ngang |

Luồng trực tiếp đã chạy bằng tài khoản Demo thật: thẻ công việc đúng quyền → trang nhà xe → chọn ngày → chỉ tìm chuyến nhà xe đã chọn → chọn ghế → gửi thông tin hành khách → giữ ghế và lưu vé → hiển thị QR chuyển khoản thật → đối chiếu lịch sử vé và manifest nhà xe → huỷ vé → xác nhận trạng thái cancelled trong DB → ghế mở lại → vé huỷ vẫn có trong lịch sử.

Hai vé dùng để kiểm tra trên điện thoại/laptop đã được huỷ và giải phóng ghế. Bản ghi huỷ vẫn lưu theo luồng thông thường. Không chuyển tiền ngân hàng; do đó chưa kiểm chứng ngân hàng → webhook → xác nhận thanh toán bằng giao dịch thực tế trong lần kiểm tra này. Các nhánh xử lý thanh toán/hoàn tiền trong DB đã được kiểm thử ở nhóm nghiệp vụ, nhưng không thay thế thử nghiệm ngân hàng thật.

## Các điểm chưa đồng bộ

### 1. Vé đã xác nhận không tự cập nhật khi nhà xe đổi trạng thái

`src/pages/BusTicket.jsx:58` chỉ bật polling khi trạng thái `held`. Với vé `confirmed`, không có polling/focus refresh. Kiểm tra có kiểm soát đã đổi dữ liệu máy chủ từ confirmed sang cancelled, đưa cửa sổ về focus và chờ hơn một chu kỳ polling: không có request đọc lại vé; giao diện vẫn hiện xác nhận.

Ưu tiên cao: cập nhật vé đang hoạt động khi focus/visibility thay đổi, và dùng polling/realtime có kiểm soát cho cả confirmed. Cần chống phản hồi cũ ghi đè trạng thái mới.

### 2. Lỗi tải lịch sử làm biến mất toàn bộ mục vé xe

`src/components/booking/MyBusTickets.jsx:17` bắt mọi lỗi rồi đặt dữ liệu về null; component trả null. Đã tái hiện API 503: không có mục `#bus`, không có thông báo lỗi hoặc nút thử lại. Người dùng không biết vé vẫn tồn tại trong DB.

Cần phân biệt loading, empty, error và ready, giữ thông báo lỗi cùng nút thử lại.

### 3. Nút Back làm ô tìm kiếm và URL/kết quả khác tuyến

`src/pages/BusSearch.jsx:55` khởi tạo form từ URL đúng một lần. Query ở dòng 62 theo URL, nhưng form không theo thay đổi URL. Đã tái hiện: tìm Hà Nội–Sa Pa, đổi sang Đà Nẵng–Huế rồi Back; URL và kết quả trở lại Hà Nội nhưng ô điểm đi vẫn là Đà Nẵng.

Cần đồng bộ form khi lịch sử URL thay đổi, đồng thời giữ riêng các thay đổi nháp trước khi gửi tìm kiếm.

### 4. Chưa chốt phiên bản frontend công khai

Các file bus chính vẫn untracked/chưa commit (`BusSearch.jsx`, `BusPartner.jsx`, `BusOperators.jsx`, `MyBusTickets.jsx` và các file liên quan). Database và Edge Function đã triển khai, nhưng không có URL/deployment metadata trong phiên này để chứng minh frontend công khai đã dùng cùng bản build. Việc kiểm thử trực tiếp ở trên dùng frontend preview local kết nối máy chủ thật.

Cần commit/push đúng phạm vi, deploy frontend và smoke test lại URL công khai trước khi xác nhận đồng bộ phát hành.

### 5. Menu tài khoản chưa có liên kết quản lý nhà xe

`src/components/layout/Nav.jsx:64` dựng liên kết theo quyền khách sạn/tour/admin, chưa có quyền bus. Thẻ công việc và bộ chuyển workspace đã có nhà xe, nên vẫn vào được từ trang tài khoản, nhưng điều hướng tài khoản chưa nhất quán giữa các loại đối tác.

## Bằng chứng cục bộ

- `test-results/bus-sync-unit.log`: 62 kiểm thử nghiệp vụ đạt.
- `test-results/bus-live-sync-audit.json`: kết quả luồng thật ở hai kích thước màn hình; không chứa mật khẩu/token hoặc thông tin tài khoản ngân hàng.
- `test-results/bus-sync-negative-audit.json`: ba tình huống lỗi được tái hiện.
- `test-results/bus-sync-audit.spec.js`: kiểm tra có kiểm soát để chứng minh hành vi chưa đồng bộ; các test này ghi nhận lỗi hiện hữu, không phải xác nhận lỗi đã được sửa.

Lần kiểm tra này không sửa mã nghiệp vụ hoặc triển khai thêm phiên bản. Các kiểm thử SSR tổng thể đã có vấn đề treo ở lần kiểm tra trước không được coi là đã đạt chỉ vì nhóm kiểm thử vé xe đạt.
