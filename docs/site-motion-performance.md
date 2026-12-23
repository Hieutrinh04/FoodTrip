# Hiệu ứng giao diện FoodTrip

Chromium headless, bản dựng Vite và dữ liệu mô phỏng cục bộ, 3 lượt mỗi cấu hình. Cả hai báo 4 luồng CPU, bật chuyển động. Laptop 1366×768, DPR 1, CPU chậm 2 lần. Điện thoại cảm ứng 375×812, DPR 2, CPU chậm 4 lần.

Đo khoảng cách giữa các lần gọi requestAnimationFrame khi cuộn tối đa 1.800 px rồi trở về đầu trang, chuyển từ trang chủ sang /plan và chọn điểm đến. Mỗi ô là trung vị của 3 lượt. P95 là thời gian khung hình ở phân vị 95, thấp hơn là tốt hơn. Số liệu phản ánh nhịp trình duyệt, không đo trực tiếp GPU thiết bị thật. Không suy rộng sang bản đồ, 3D hoặc các trang chưa đo.

| Cấu hình | Tác vụ | FPS trước | FPS sau | P95 trước (ms) | P95 sau (ms) |
|---|---|---:|---:|---:|---:|
| laptop | Cuộn trang chủ | 34.1 | 60 | 33.4 | 16.8 |
| laptop | Mở lịch trình | 43.3 | 52.4 | 50 | 33.4 |
| laptop | Chọn điểm đến | 60 | 60 | 16.7 | 16.7 |
| laptop | Cuộn lịch trình | 38.5 | 60 | 33.4 | 16.7 |
| phone | Cuộn trang chủ | 55.7 | 59.6 | 33.3 | 16.8 |
| phone | Mở lịch trình | 34.9 | 41.8 | 83.4 | 100 |
| phone | Chọn điểm đến | 56 | 56.6 | 33.3 | 16.8 |
| phone | Cuộn lịch trình | 60 | 60 | 16.7 | 16.7 |

## Đo lại trên PowerShell

Đổi tên thư mục đầu ra cho từng bản. Chạy tuần tự và để trống cổng 4181.

```powershell
$env:VITE_SUPABASE_URL="http://127.0.0.1:54329"
$env:VITE_SUPABASE_ANON_KEY="sb_publishable_e2e_mock_only"
node_modules/.bin/vite.cmd build --mode e2e --outDir test-results/fps-local
node scripts/benchmark-site-motion.mjs test-results/fps-local 3
```

Kết quả từng lượt nằm ở `test-results/fps-local-report.json`. Trường `over50` đếm các khoảng khung hình dài hơn 50,5 ms.

## Đo mở trang sau khi tách mã tạo lịch trình và chia danh sách Khám phá

Mỗi ô so sánh trung vị 3 lượt trước và sau lần tối ưu thứ hai, cùng cấu hình giả lập ở trên. Đo khi vừa tải trang chủ và chưa cuộn. Nút tạo lịch trình được kích hoạt bằng mã, đo 1.300 ms. Cột thời gian chờ bên dưới tính tới khung đầu tiên có nút chọn thành phố hiển thị và được bật. Các trang tiếp theo dùng điều hướng nội bộ bằng popstate, đo trong 1.100 ms mỗi trang theo cùng thứ tự trên hai bản. Đây là FPS trong lúc chuyển trang, không đo thao tác bên trong hay thời gian chờ API thật. Cột khung lâu nhất lấy trung vị của giá trị lớn nhất trong mỗi lượt. Số liệu phụ thuộc tải máy và môi trường thử nghiệm.

| Đường dẫn | Laptop FPS | Điện thoại FPS | Khung lâu nhất laptop (ms) | Khung lâu nhất điện thoại (ms) |
|---|---:|---:|---:|---:|
| /plan | 46.3 → 50.9 | 26.7 → 35.7 | 100 → 83 | 250 → 217 |
| /explore | 25.5 → 52.8 | 25.9 → 44.8 | 650 → 117 | 1000 → 167 |
| /nearby | 51 → 54.6 | 51.9 → 47.5 | 133 → 83 | 167 → 233 |
| /community | 56.4 → 53.7 | 52.8 → 54.6 | 83 → 133 | 100 → 83 |
| /share | 55.5 → 55.5 | 49.3 → 47.3 | 100 → 83 | 200 → 183 |
| /tickets | 56.4 → 56.4 | 51.8 → 51.8 | 67 → 67 | 133 → 117 |
| /flights | 56.4 → 57.3 | 51 → 48.4 | 50 → 33 | 117 → 100 |
| /hop-tac | 54.5 → 56.4 | 51.1 → 52.8 | 100 → 67 | 167 → 133 |
| /account | 51.9 → 56.4 | 46.6 → 46.6 | 133 → 83 | 200 → 233 |
| /saved | 60 → 60 | 59.1 → 59.1 | 17 → 17 | 33 → 33 |
| /trips | 60 → 60 | 59.1 → 59.1 | 17 → 17 | 33 → 33 |
| /bookings | 56.4 → 58.2 | 48.4 → 50 | 50 → 50 | 117 → 117 |
| /checkout | 58.2 → 59.1 | 60 → 58.2 | 33 → 33 | 17 → 33 |
| /help | 57.3 → 56.4 | 51.9 → 53.6 | 50 → 67 | 117 → 100 |

| Thời gian chờ nút chọn thành phố | Trước → sau (ms) |
|---|---:|
| laptop | 683 → 433 |
| phone | 900 → 733 |

Một lượt mở /plan trên điện thoại sau tối ưu không ghi nhận được nút trong cửa sổ đo 1.300 ms. Kịch bản chờ thêm cho đến khi nút hiển thị rồi mới chuyển qua trang tiếp theo. Lượt đó được xếp chậm nhất để lấy trung vị, không gán thời gian cụ thể. FPS phản ánh cả lúc chờ tải, vì vậy cần đối chiếu thời gian chờ và khoảng khựng thay vì chỉ dựa vào FPS.

Chạy lại sau bước build ở trên bằng `node scripts/benchmark-site-motion.mjs test-results/fps-local 3 --routes`. Báo cáo chi tiết nằm trong `test-results/fps-local-routes-report.json`. Dữ liệu giả lập có thể trống ở các trang cá nhân. Bản đồ không tải dữ liệu ngoài, chưa đo WebGL và FPS khi tham quan 3D.
