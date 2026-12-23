# Cải tiến hệ sinh thái theo thứ tự — 12/12/2026

## 1. Lịch chuyến đi chung

Mở `/bookings#journey` (Đặt chỗ của tôi → Lịch chung).

- Gom phòng, tour và từng lượt xe/máy bay tương lai từ các đơn gốc. Không tạo bản sao trạng thái đặt chỗ hoặc dữ liệu cần đối soát lại.
- Một RPC chỉ trả dữ liệu tài khoản đang đăng nhập. Không trả thông tin liên hệ, tài khoản ngân hàng hoặc người đi cùng. Tối đa 400 mục gần nhất, báo rõ nếu bị cắt bớt.
- Tách hai lượt khứ hồi thành hai hoạt động, mỗi hoạt động dẫn về đơn khứ hồi chung. Không tạo thêm dòng tổng đơn trong lịch.
- Phân biệt đang chờ/tạm giữ với đã đặt; loại đơn huỷ, hết hạn giữ ghế, phòng bị từ chối và dịch vụ đã kết thúc.
- Giờ hiển thị cố định Việt Nam UTC+7, kể cả thiết bị dùng múi giờ khác. Phòng chỉ ghi ngày nhận/trả, không tự đặt giờ nhận phòng.
- Hai khoảng thời gian giao nhau được cảnh báo; tour diễn ra trong kỳ lưu trú không bị coi là trùng phòng. Hai phòng trùng ngày có cảnh báo riêng. Hai hoạt động nối tiếp dưới 90 phút có xe/máy bay được nhắc kiểm tra thời gian chuyển tiếp.
- Cảnh báo không tính khoảng cách, thủ tục lên máy bay hoặc đảm bảo khách kịp chuyến. Hiện dữ liệu nội địa/Demo, chưa xử lý lịch quốc tế nhiều múi giờ.
- Tự cập nhật khi có tín hiệu thay đổi, trở lại tab, có mạng và mỗi 30 giây khi hiển thị. Giữ dữ liệu tốt gần nhất khi đọc lỗi.

Mã: `JourneyTimeline.jsx`, `journeyTimeline.js`, RPC `my_journey_timeline` trong migration `20261212018000`.

## 2. Màn hình vận hành chung

Mở `/admin?tab=operations` (Quản trị → Vận hành & tài chính).

- Gom phòng/tour cần xác nhận, giao dịch SePay cần xem và hoàn tiền phòng/tour/xe/máy bay.
- Ưu tiên khoản hoàn chờ hơn 48 giờ, sau đó giao dịch bất thường. Mốc 48 giờ là quy ước nhắc việc nội bộ, không phải SLA hoàn tiền.
- Một khoản hoàn khứ hồi chỉ xuất hiện một việc; tiền hoàn là tổng các lượt, không cộng lại đầu đơn.
- Báo thiếu tài khoản nhận hoàn. Không hiển thị ngân hàng, số tài khoản hoặc thông tin cá nhân trong bảng gom việc.
- Với giao dịch trả thiếu, chỉ giữ trong danh sách khi đơn vẫn chờ tiền; các khoản trả thiếu đã được bù đủ không tiếp tục tạo việc ở màn hình này.
- Dẫn tới mục dịch vụ gốc để xem/xử lý theo quyền và kiểm tra trạng thái mới. Màn hình gom việc không tự xác nhận đơn hoặc tự hoàn tiền.
- Hiển thị 100 việc ưu tiên đầu tiên và tổng số việc. Các mục dịch vụ gốc vẫn là nơi xem chi tiết đầy đủ.
- Tuổi khoản hoàn lấy mốc huỷ/hết giữ chỗ hoặc thông báo hoàn tiền, không lấy ngày tạo đơn để kết luận hoàn chậm. Dữ liệu cũ thiếu mốc được ghi là chưa biết, không tự gán quá hạn.

Mã: `EcosystemOperations.jsx`, RPC `admin_ecosystem_operations`, migrations `20261212019000` và `20261212020000`.

## 3. Báo cáo tiền thu, hoàn, hoa hồng và công nợ

Cùng màn hình Vận hành & tài chính, số liệu toàn thời gian:

- Tiền vào dùng khoản SePay đã ghi nhận, không lấy tổng giá niêm yết của đơn. Loại provider giả lập, giao dịch ra và chuyển sai tài khoản. QR Demo thu tiền thật vẫn là tiền thật.
- Tiền ngoại lệ cần rà soát nằm trong tiền vào và được trình bày riêng, không cộng thêm lần nữa.
- Tiền hoàn đã ghi nhận và đang chờ hoàn lấy số tiền hoàn trên từng đơn; dùng các lượt xe làm đơn vị phân bổ, không cộng cả tổng khứ hồi.
- Tách phải trả/phải thu đối tác đã lập kỳ, chưa bù trừ hai chiều.
- Tách khoản đủ điều kiện chưa lập kỳ và hoa hồng dự kiến từ chính các hàm đối soát hiện có, tránh tự viết thêm công thức khác với màn hình đối tác.
- Tách khoản đã ghi nhận trả đối tác và hoa hồng đã lập kỳ. Không coi hoa hồng đã lập kỳ là tiền đã thu hoặc lợi nhuận.

Giới hạn: đây là tổng hợp sổ ứng dụng, chưa phải sổ kế toán chuẩn hoặc số dư ngân hàng. Hoàn tiền/trả đối tác là trạng thái quản trị đã ghi nhận, chưa có webhook xác nhận giao dịch ra. Tiền trả trực tiếp cho đối tác không nằm trong khoản SePay nhận. Máy bay Demo không tạo công nợ hãng hàng không thật. Chưa có bộ lọc kỳ báo cáo/xuất sổ hợp nhất trong màn hình này.

## 4. Email thật — đang chờ cấu hình

Người dùng xác nhận chưa có URL công khai và người gửi đã xác minh. Không bật giả hoặc đánh dấu email là đã gửi.

Cần `RESEND_API_KEY`, `EMAIL_FROM` từ người gửi đã xác minh và `SITE_URL` HTTPS công khai. Khóa phải đặt trong môi trường máy chủ; `.env.local` có thể dùng để chuẩn bị, không đưa vào Git. SMTP đăng nhập/khôi phục Supabase Auth là cấu hình riêng. Hàng đợi và thông báo trong ứng dụng tiếp tục hoạt động theo cơ chế hiện có.

## 5. Đo và giảm tải bản đồ/3D

Đã sửa trang khám phá: điện thoại đang ở danh sách không khởi tạo hoặc tải mô-đun bản đồ. Khi mở bản đồ mới tải; sau đó đổi danh sách/bản đồ không dựng lại bản đồ. Desktop từ 1024px vẫn tải bản đồ vì giao diện hiển thị song song. Có xử lý đổi kích thước cửa sổ.

Kiểm thử trình duyệt xác nhận số yêu cầu `ExploreMap.jsx` trên điện thoại: **0 trước khi mở, 1 sau khi mở, vẫn 1 sau khi đổi qua lại**; chạy với CPU throttling 4x. Desktop được kiểm tra riêng. Đây là kiểm tra trì hoãn mã và giao diện, không đo tile mạng thật hay FPS của bản đồ ngoài đời. Chunk MapLibre production vẫn khoảng 1.076 kB trước gzip / 292 kB gzip; cải tiến này trì hoãn tải, không làm chunk nhỏ đi.

Mở rộng `scripts/benchmark-walk.mjs` với `--cpu=4`, số long task, tổng thời gian chặn, heap và renderer; thêm `--quick` / `--laptop` để đo từng cấu hình. Kết quả gốc: [JSON phép đo](performance/ecosystem-cpu4-20261212.json).

| Chỉ số | Chùa Một Cột, 375×900, CPU 4x |
| --- | ---: |
| Thời gian tới trạng thái nhân vật idle | 93,9 giây |
| Tốc độ khung hình trong cửa sổ đo | 4,02 FPS |
| Draw calls trung vị | 140 |
| Tam giác trung vị | 86.000 |
| JS heap trình duyệt báo cáo | khoảng 167 MB |
| Render scale thực tế | khoảng 0,699 |
| Long task lớn nhất | 41,3 giây |

**Chưa đạt mục tiêu mượt trong cấu hình đo này.** Phép đo dùng build development, backend mock, GPU phần mềm SwiftShader và CPU chậm 4x; không phải điểm benchmark điện thoại thật hay build production. Heap do Chromium báo cáo có thể được làm tròn, không bao gồm toàn bộ GPU memory. Ambient clock được cố định theo harness để lặp cảnh, không phải phép đo toàn bộ hoạt động thực tế. Không dùng kết quả này để khẳng định tất cả điện thoại chạy 4 FPS, hoặc đã tối ưu xong 3D.

Việc cần đo tiếp: build production trên điện thoại yếu thực tế; cold/warm entry, phản hồi điều khiển, long-task trace khi dựng hình, GPU/shader và giải phóng bộ nhớ khi đổi cảnh. Bản đồ cần thêm phép đo tải tile thật dưới mạng chậm bằng cấu hình nhà cung cấp đã kiểm soát.

## Kiểm chứng và triển khai

- 50 kiểm thử Node đạt: schema toàn bộ migrations, quyền admin/tenant, lịch riêng tư, cảnh báo trùng/giờ chuyển tiếp, loại tiền mô phỏng và chuyển sai tài khoản, khoản hoàn khứ hồi không tính hai lần.
- UI lịch chung/vận hành/lịch sử đặt phòng đạt trên 375px và 1280px (6 bài). Kiểm tra trì hoãn bản đồ đạt trên điện thoại CPU 4x và desktop; bài desktop được sửa điều kiện test vì nút chuyển view vốn ẩn ở desktop rồi chạy lại đạt.
- Build đạt; lint không có lỗi, còn cảnh báo cũ trong file tài liệu slide.
- Migrations `18000`, `19000`, `20000` đã áp dụng lên DB liên kết. Các RPC mới được gọi trên máy chủ thật; bài kiểm tra giao dịch thử dùng rollback, không chuyển tiền hoặc giữ lại đơn thử.
- Không triển khai hosting frontend hoặc push Git trong đợt này. Mã giao diện ở workspace.
