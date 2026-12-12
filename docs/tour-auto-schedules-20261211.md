# Lịch khởi hành tour tự nối tiếp — 11/12/2026

Theo yêu cầu bật đặt tour bình thường, đã áp dụng migration `20261211220000_tour_rolling_schedules.sql` lên Supabase. Khởi tạo 57 quy tắc từ các tour đang công bố thuộc đơn vị được duyệt: lấy giờ, thời lượng, giá và sức chứa của chuyến mở gần nhất; các thứ trong tuần lấy từ lịch mở của 28 ngày gần chuyến mẫu. Mỗi tour duy trì 60 ngày tới và mặc định chỉ mở chuyến cách ít nhất 24 giờ. Không sao chép hướng dẫn viên sang các chuyến mới; đơn vị phân công theo từng chuyến.

Đã tạo **2.198 chuyến mới cho đủ 57 tour**, từ 13/12/2026 đến 09/02/2027 (ngày Việt Nam). Giữ nguyên từng hàng của 57 tour và 423 lịch cũ, có bản sao lưu riêng trong `backups/` không đưa lên Git. Giá, nội dung, ngày cũ và lịch có khách không bị sửa.

Tác vụ pg_cron `ft-refresh-tour-schedules` đã bật, lịch `15 17 * * *` với cron timezone GMT, tức **00:15 hằng ngày giờ Việt Nam**. Nó gọi `private.refresh_tour_schedules()` để nối thêm các ngày ở cuối cửa sổ, không phải tác vụ chạy trên trình duyệt. Chạy lại ngay sau khởi tạo trả `created: 0, tours: 57`. Chỉ tour đang công bố, đơn vị được duyệt và quy tắc bật mới được tạo lịch.

Chỉ thêm ô lịch chưa tồn tại, khoá tour khi sinh lịch và có unique index `(tour_id, starts_at)` chống trùng khi chạy đồng thời. Chuyến đã đóng được giữ nguyên; không tự mở lại, xoá hoặc cập nhật chuyến cũ. Đổi giá/sức chứa/thời gian quy tắc chỉ áp dụng cho chuyến được tạo sau đó. Tắt quy tắc dừng bổ sung mới, không huỷ các lịch hoặc đơn đã có.

Chủ đơn vị/quản lý vào **Cổng đối tác tour → Tour → Tự động bổ sung lịch khởi hành** để bật/tắt, chọn thứ trong tuần, giờ, thời lượng, sức chứa, giá, cửa sổ 7–90 ngày và thời gian báo trước 1–168 giờ. Có nút bổ sung ngay. Quản trị có cùng phần cấu hình tại **Quản trị → Đối tác tour → Tất cả tour**. Dữ liệu cấu hình chỉ tải khi mở mục. Các API kiểm tra vai trò phía máy chủ; khách và hướng dẫn viên không có quyền đổi lịch.

Bổ sung `tour_catalog_for_dates` để bước chọn tour tìm đúng khoảng ngày, kể cả ngoài 500 kết quả của danh mục khám phá. Cổng nhà tour tải phân trang thay cho giới hạn cứng 1.000 hàng, tránh bỏ sót lịch khi cửa sổ tăng.

Xác minh: 33 ca schema đạt, gồm quyền truy cập, nối lịch, lặp an toàn, dừng/tiếp tục, lịch đóng, chuyến đã đặt và tìm lịch xa. 6 ca UI lịch trình/khám phá đạt; sau sửa fixture REST của kiểm tra mới, 2 ca cấu hình lịch tự động ở 375px/1280px chạy lại đạt; thêm 6 ca hồi quy quản trị/thanh toán tour đạt (tổng 14 ca UI riêng biệt). Audit SQL máy chủ thật đạt 11 kiểm tra và ROLLBACK toàn bộ thao tác thử (giữ chỗ → nhà tour xác nhận → sửa quy tắc → khách huỷ/nhả chỗ). Bản build local kết nối Supabase thật đã đặt và huỷ thành công bằng tài khoản Demo ở 375px/1366px, không lỗi JavaScript/tràn ngang và không chuyển tiền thật. API xác nhận 57 tour có lịch và có chuyến trong khoảng 45 ngày tới. Lint/build/diff check đạt; còn một cảnh báo regex có sẵn ngoài phạm vi tour.

Chạy lại từ production preview local cổng 4187:

```powershell
node scripts/audit-tour-schedules-live.mjs --run --project=bnxqxraqmyemxfdunhar --credentials=backups/bus-demo-accounts-20261211.json
npx supabase db query --linked --file scripts/audit-tour-schedules-rollback.sql --output json
```

Tài khoản Demo và bản sao lưu không đưa lên Git. Bằng chứng local nằm trong `test-results/tour-auto-*`. Chưa triển khai hosting frontend công khai trong đợt này. Đơn giữ chỗ vẫn đi qua bước nhà tour xác nhận trước khi thanh toán theo nghiệp vụ tour hiện có.
