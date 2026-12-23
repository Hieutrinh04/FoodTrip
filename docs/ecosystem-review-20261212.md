# Đánh giá hệ sinh thái FoodTrip — 12/12/2026

FoodTrip đã có khung sản phẩm từ khám phá, lập lịch trình, đặt dịch vụ tới thanh toán, huỷ hoàn và quản lý đối tác. Phù hợp tiếp tục hoàn thiện một hệ sinh thái Demo có dữ liệu lưu thật. Chưa thể coi là hệ thống bán dịch vụ thương mại hoàn chỉnh: nguồn chuyến bay là Demo, email chưa cấu hình, một số nguồn cung/thanh toán dùng môi trường thử.

Không quy đổi thành phần trăm hoàn thiện: số tính năng có mặt không chứng minh được khả năng vận hành thực tế hoặc chất lượng của nhà cung cấp.

## Phạm vi và bằng chứng

- Rà soát routes, các trang khách hàng, quản lý đối tác, quản trị, các hàm đặt dịch vụ/thanh toán và migrations; chạy kiểm thử hồi quy các phần sửa.
- Truy vấn tổng hợp trên Supabase đã liên kết, không xuất dữ liệu cá nhân hoặc giá trị secret.
- Snapshot máy chủ: 57 cơ sở bật kho phòng, 57 tour xuất bản, 15 nhà xe được duyệt; 3.832 chuyến xe mở trong tương lai và 2.222 lịch tour trong tương lai. Đây là số bản ghi, bao gồm dữ liệu mẫu; không phải cam kết tất cả còn chỗ hoặc phục vụ thật.
- 35 chuyến bay Demo tương lai đã được lưu; tìm kiếm Demo có thể tạo thêm chuyến theo tuyến/ngày. Không dùng số đã lưu để kết luận độ phủ hàng không thật.
- 13 cron job FoodTrip đều đang bật; không có bản ghi cron thất bại trong 24 giờ tại thời điểm kiểm tra. Điều này không chứng minh email đã tới hộp thư hoặc mọi lần gọi dịch vụ ngoài đều thành công.
- Không có bảng thường trong schema public bị tắt RLS. Kiểm thử nhiều vai trò/tenant đạt; đây không phải một cuộc kiểm toán an ninh toàn diện.
- Metadata cấu hình máy chủ: có CRON_SECRET; thiếu RESEND_API_KEY, EMAIL_FROM và SITE_URL. Không kiểm tra xác nhận SMTP của Supabase Auth trong đợt này.
- `npm audit --omit=dev`: không báo lỗ hổng trong dependency production tại thời điểm chạy. Không bao gồm kiểm toán logic ứng dụng hoặc toàn bộ công cụ phát triển.

## Mức hoàn thiện theo hành trình

| Mảng | Đã có | Phần cần hoàn thiện tiếp |
| --- | --- | --- |
| Khám phá và cộng đồng | Điểm đến, quán ăn, đánh giá, nội dung cộng đồng, sự kiện, bản đồ/3D | Kiểm duyệt và cập nhật nội dung thật; đo hiệu năng thiết bị yếu bằng ngân sách tải rõ ràng |
| Lịch trình | Tạo/lưu/chia sẻ lịch trình, chọn dịch vụ, phòng chia sẻ GPS riêng | Gom các dịch vụ đã mua vào một lịch theo ngày; cảnh báo trùng giờ và thời gian chuyển địa điểm |
| Khách sạn | Kho phòng đối tác, đặt, QR/trả tại cơ sở, xác nhận, huỷ hoàn | Duy trì phòng/giá thật; phân biệt nguồn đối tác đặt trực tiếp với nguồn tham khảo Hotelbeds test |
| Tour | Đơn vị tour, lịch khởi hành tự gia hạn, giữ chỗ, xác nhận, thanh toán/huỷ hoàn | Kiểm chứng lịch, hướng dẫn viên, điều kiện thực hiện ngoài đời; xử lý ngoại lệ vận hành |
| Xe khách | Nhà xe, tuyến/chuyến, sơ đồ ghế, khứ hồi, thanh toán chung, huỷ hoàn | Chuyển từ tài khoản/đội xe Demo sang đối tác thật đã kiểm chứng; kiểm tra quy trình lên xe |
| Máy bay | Tìm chuyến Demo, chọn ghế hai lượt, đặt, QR thử, huỷ hoàn | Cần nhà cung cấp và quyền xuất vé để có PNR/vé hàng không thật; ghế Demo không phải ghế được hãng xác nhận |
| Thanh toán | Nhận giao dịch, xử lý trả thiếu, giữ chỗ, hoàn tiền theo từng loại dịch vụ | Báo cáo tài chính chung phân tách tiền thu, tiền hoàn, công nợ đối tác, hoa hồng và tiền thử; rà soát giao dịch ngoại lệ |
| Thông báo | Chuông trong app, hàng đợi email, chống gửi trùng và trạng thái lỗi | Bật email với người gửi xác minh + URL HTTPS; theo dõi bounce/delivery thay vì chỉ provider accepted |
| Đối tác/quản trị | Phân quyền theo tổ chức, quản lý dịch vụ, đối soát/hoàn, liên hệ hỗ trợ, diagnostics | Bảng công việc ưu tiên chung cho đơn cần xác nhận, hoàn quá hạn và sự cố; diễn tập phục hồi backup |

## Đã cải tiến trong đợt này

1. Lịch sử khách sạn tự làm mới mỗi 10 giây khi trang hiển thị, khi trở lại tab, có mạng và nhận tín hiệu thay đổi đặt chỗ. Giữ dữ liệu lần đọc tốt gần nhất khi tải lỗi; không để lượt đọc cũ ghi đè kết quả huỷ vừa thành công. Chặn thao tác huỷ lặp trong khi đang xử lý.
2. Các thao tác tạo/huỷ/cập nhật tài khoản hoàn tiền khách sạn phát tín hiệu đồng bộ giống các dịch vụ khác. Tín hiệu giữa tab không chứa nội dung đặt chỗ hoặc thông tin khách hàng.
3. Trang đặt chỗ có thanh chuyển nhanh khách sạn/tour/vé xe/máy bay và lối vào lịch trình, tìm vé; dùng được trên laptop và điện thoại.
4. Diagnostics quản trị theo dõi đủ 13 tác vụ thay vì 7, thêm lịch tour/chuyến xe tương lai và trạng thái chính sách tiền thử. Không suy ra chuyến bay thật chỉ vì QR đã được bật.
5. Banner Demo nói đúng việc QR có thể thu tiền thật. Cờ banner không còn bị công cụ preflight coi là cấu hình bắt buộc khi ứng dụng có mặc định tắt.
6. Tổng quan tiền phòng dùng `coalesce(transfer_total,total_price)` thay vì luôn lấy giá niêm yết. Ví dụ 1.920.000đ/1.920đ được cộng theo 1.920đ; đơn cũ giữ giá trị đã lưu. Tiền hoàn lấy `refund_amount` khi hoàn tất, kể cả đơn còn payment_status paid. Đơn bị khách sạn từ chối chỉ nằm trong số cần hoàn khi refund_status pending. Nhãn báo cáo nói rõ phạm vi tiền phòng; không coi đây là doanh thu toàn hệ sinh thái hoặc sổ ngân hàng.

Các file chính: `src/pages/MyBookings.jsx`, `src/lib/bookings.js`, `src/components/portal/SystemReadiness.jsx`, `src/components/layout/Layout.jsx`, `src/pages/Admin.jsx`, migrations `20261212016000` và `20261212017000`.

## Kiểm chứng

- 49 kiểm thử Node đạt: replay toàn bộ migrations, phân quyền nhiều tenant/vai trò, luồng dữ liệu và các kiểm tra mới. Không chạy lại các bài sinh toàn bộ cặp tuyến xe có chi phí cao trong đợt này.
- UI trên 375px và 1280px: đồng bộ lịch sử khách sạn qua đổi trạng thái/mất mạng/thử lại, chuyển mục dịch vụ, diagnostics/email, QR trả thiếu và huỷ hoàn vé máy bay Demo. Hai lượt chạy đều đạt (8 và 10 lượt kiểm thử, có các bài email lặp giữa hai lượt).
- Build đạt; preflight tĩnh đạt, vẫn báo đúng cảnh báo Hotelbeds test và VNPay sandbox. Lint không có lỗi, còn một cảnh báo có sẵn trong tài liệu slide `bao-cao/slide-bao-ve/apply_theme.js`.
- Build vẫn có chunk bản đồ và 3D khoảng 1 MB trước gzip; cần đo tải và FPS trên thiết bị thực trước khi kết luận toàn website mượt.
- Hai migrations đã được áp dụng lên DB liên kết. Giao diện là mã trong workspace; đợt này không triển khai frontend lên một URL hosting công khai.
- 21 kiểm tra trên DB máy chủ thật đạt trong một transaction rollback: diagnostics 13 job, chính sách Demo, tổng quan tiền phòng 1.920đ, nhận tiền trả thiếu/bổ sung, quyền huỷ, hoàn tiền và thông báo máy bay. Không gọi ngân hàng, không chuyển tiền thật, không giữ lại bản ghi thử.

## Thứ tự tiếp tục

1. **Vận hành và sự cố:** một hàng công việc chung cho xác nhận đơn, chuyển thiếu/dư, tiền đến sau hết giữ chỗ, hoàn còn thiếu tài khoản và hỗ trợ khách. Báo cáo tài chính chung cần tránh đếm hai lần đơn khứ hồi và tách tiền Demo/tiền thật.
2. **Liền mạch chuyến đi:** timeline theo ngày liên kết phòng, tour, lượt đi/lượt về; cảnh báo xung đột lịch và dẫn khách tới việc tiếp theo. Không tạo thêm một nguồn trạng thái song song với các đơn gốc.
3. **Email và phát hành:** có URL HTTPS công khai, email gửi đã xác minh; cấu hình biến máy chủ, kiểm thử nhận email thực và đăng nhập/khôi phục tài khoản riêng. Chưa có tên miền riêng không ngăn việc hoàn thiện giao diện/local Demo.
4. **Chất lượng đo được:** ngân sách tải trang/map/3D, đo thiết bị yếu, kiểm thử tải giữ ghế/phòng, giám sát lỗi, cảnh báo cron/queue và thử khôi phục bản sao lưu.
5. **Thương mại thật khi có nhu cầu:** xác minh nhà xe/nhà tour/khách sạn, nguồn cung và điều khoản; kết nối nhà cung cấp hàng không. Không coi tồn kho giả lập hoặc thanh toán thử là dịch vụ đã được nhà cung cấp xác nhận.

Không thay thế hoặc xoá dữ liệu tour/chuyến/đơn đang có trong đợt cải tiến này.
