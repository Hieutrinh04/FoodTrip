# Độ ổn định khi tham quan 3D trên FoodTrip

Ngày 16/12/2026, Chromium dùng GPU Intel Iris Plus qua ANGLE D3D11. Chế độ Mượt, sáng ban ngày, trời quang, có chuyển động, khung 375 × 900. Chromium làm chậm CPU 4 lần trong đoạn đo. GPU, RAM, nhiệt độ và thao tác chạm của điện thoại thật chưa được mô phỏng. Độ phân giải bên trong cảnh tự điều chỉnh.

Bài thử mở cùng tám cảnh theo thứ tự bên dưới, kéo camera 7,5 giây mỗi chế độ, bỏ 1,5 giây đầu. Toàn cảnh có thu phóng. Khi đi bộ, bài thử giữ W và kéo đồng thời, kiểm tra cả quãng đường và góc quay. Số đo dựa trên thời điểm ứng dụng gửi khung hình cho WebGL, không đo độ trễ màn hình. Dữ liệu dịch vụ dùng bản mô phỏng cục bộ.

Từng dòng so sánh một lượt trước và hai lượt sau. FPS thấp nhất tính trên cửa sổ trượt một giây bắt đầu từ các khung hình đã ghi, lấy giá trị thấp hơn giữa hai lượt sau. P95 là thời gian mà 95% khung hình không vượt quá. Cột P95 sau lấy giá trị cao hơn giữa hai lượt. Tải nền của máy có thể thay đổi giữa các lượt.

## Xoay và thu phóng

| Địa điểm | FPS trước | FPS sau 1 / 2 | FPS thấp nhất sau | P95 trước → sau (ms) | Lệnh vẽ trước → sau 1 / 2 | Rộng cảnh sau 1 / 2 (px) |
|---|---:|---:|---:|---:|---:|---:|
| Chùa Một Cột | 36.78 | 62.76 / 66.98 | 48 | 52 → 26 | 183 → 94 / 94 | 375 / 375 |
| Ngọ Môn | 39.2 | 57.09 / 50.34 | 41 | 45 → 31 | 144 → 125 / 126 | 375 / 318 |
| Cầu Rồng | 37.5 | 66.86 / 36.66 | 32 | 46 → 42 | 152 → 96 / 96 | 375 / 318 |
| Chùa Cầu | 34.85 | 55.7 / 35.77 | 32 | 59 → 44 | 139 → 123 / 123 | 375 / 262 |
| Tháp Bà Ponagar | 32.59 | 58.91 / 49.23 | 39 | 62 → 34 | 161 → 92 / 92 | 375 / 262 |
| Chợ Bến Thành | 23.47 | 60.67 / 31.84 | 30 | 114 → 49 | 151 → 124 / 124 | 375 / 206 |
| Tràng An | 25.6 | 48.01 / 36.41 | 30 | 96 → 41 | 166 → 126 / 126 | 375 / 206 |
| Ruộng bậc thang Sa Pa | 24.61 | 18.78 / 40.2 | 6 | 112 → 137 | 181 → 123 / 123 | 278 / 206 |

Xoay và thu phóng · Trước · 31.8 FPS trung bình, 26.0% khung trên 33,3 ms và 8.2% trên 50 ms.

Xoay và thu phóng · Sau · 48.5 FPS trung bình, 8.5% khung trên 33,3 ms và 1.6% trên 50 ms.

## Vừa đi vừa xoay

| Địa điểm | FPS trước | FPS sau 1 / 2 | FPS thấp nhất sau | P95 trước → sau (ms) | Lệnh vẽ trước → sau 1 / 2 | Rộng cảnh sau 1 / 2 (px) |
|---|---:|---:|---:|---:|---:|---:|
| Chùa Một Cột | 54.46 | 60.08 / 68.54 | 48 | 31 → 26 | 73 → 65 / 65 | 375 / 375 |
| Ngọ Môn | 49.97 | 68.12 / 44.78 | 35 | 32 → 40 | 60 → 59 / 59 | 375 / 318 |
| Cầu Rồng | 51.36 | 71.83 / 45.44 | 41 | 30 → 38 | 61 → 58 / 58 | 375 / 318 |
| Chùa Cầu | 44.88 | 61.4 / 39.29 | 29 | 33 → 43 | 90 → 88 / 86 | 375 / 262 |
| Tháp Bà Ponagar | 48.71 | 73.08 / 50.52 | 44 | 34 → 33 | 66 → 60 / 61 | 375 / 262 |
| Chợ Bến Thành | 26.87 | 47.02 / 31.73 | 6 | 89 → 52 | 66 → 66 / 66 | 375 / 206 |
| Tràng An | 36.81 | 50.76 / 51.09 | 20 | 46 → 42 | 59 → 57 / 58 | 375 / 206 |
| Ruộng bậc thang Sa Pa | 41.66 | 61.76 / 43.91 | 39 | 38 → 37 | 69 → 59 / 60 | 262 / 206 |

Vừa đi vừa xoay · Trước · 44.3 FPS trung bình, 8.7% khung trên 33,3 ms và 2.5% trên 50 ms.

Vừa đi vừa xoay · Sau · 54.3 FPS trung bình, 4.9% khung trên 33,3 ms và 0.7% trên 50 ms.


## Kiểm tra bản cuối

Sau hai lượt trên, Sa Pa dùng các dải mặt ruộng thay cho khối đặc ở xa và Chợ Bến Thành giảm chi tiết hình học trái cây. Đo thêm một lượt trên cả tám cảnh, chụp ảnh sau mỗi đoạn đo. Các cột tương ứng với FPS trung bình, FPS trong giây thấp nhất và tỷ lệ khung hình vượt 33,3 ms.

| Cảnh | Xoay | Đi và xoay |
|---|---:|---:|
| Chùa Một Cột | 71.18 / 57 / 0.2% | 61.2 / 19 / 1.9% |
| Ngọ Môn | 57.1 / 38 / 3.2% | 73.07 / 68 / 0.2% |
| Cầu Rồng | 69.54 / 50 / 0.5% | 73.37 / 66 / 0.0% |
| Chùa Cầu | 58.74 / 39 / 1.7% | 69.61 / 56 / 0.2% |
| Tháp Bà Ponagar | 73.05 / 64 / 0.0% | 74.79 / 74 / 0.0% |
| Chợ Bến Thành | 67.1 / 53 / 0.0% | 65.15 / 44 / 1.0% |
| Tràng An | 62.82 / 51 / 0.8% | 73.03 / 66 / 0.2% |
| Ruộng bậc thang Sa Pa | 72.41 / 62 / 0.9% | 74.97 / 75 / 0.0% |

Ở lượt đo tám cảnh cuối, trung bình khi xoay là 66,5 FPS và vừa đi vừa xoay là 70,6 FPS. Trong 16 trường hợp, 15 trường hợp có giây thấp nhất trên 30 FPS. Đo riêng Chùa Một Cột sau khi chỉnh vị trí nút chỉ đường trên điện thoại, kết quả xoay là 73,93 FPS (thấp nhất 71), đi và xoay là 68,2 FPS (thấp nhất 49). Lượt đo riêng không thay thế số đo 19 FPS trong bảng. Chưa xác định được nguyên nhân của lần khựng này.

Kết quả dao động đáng kể giữa các lượt, kể cả ở những cảnh không thay đổi mô hình. Chưa thể quy toàn bộ chênh lệch cho việc tối ưu hay kết luận mọi điện thoại yếu đều duy trì trên 30 FPS.

## Chạy lại trên Windows

```powershell
$env:ORBIT_GPU="1"
$env:ORBIT_CPU="4"
$env:ORBIT_WALK="1"
$env:ORBIT_PERF="1"
$env:ORBIT_SHOT="stableLast"
node_modules/.bin/playwright.cmd test --config e2e/playwright.ui.config.js walkOrbitPerf.spec.js --project=375px
```

## Đo thêm sau khi điều chỉnh độ phân giải tự động

Cùng cấu hình trên, bỏ biến ORBIT_SHOT, đặt ORBIT_ONLY thành `chua-mot-cot,chua-cau,cho-ben-thanh` cho lượt đầu và `cho-ben-thanh` cho hai lượt riêng. Mỗi ô là FPS trung bình / FPS trong giây thấp nhất.

| Cảnh | Xoay | Đi và xoay |
|---|---:|---:|
| Chùa Một Cột | 69,06 / 61 | 67,68 / 46 |
| Chùa Cầu | 69,33 / 57 | 74,16 / 73 |
| Chợ Bến Thành | 34,42 / 27 | 29,04 / 13 |
| Chợ Bến Thành sau khi cho phép giảm độ phân giải sớm khi quá tải nặng | 71,66 / 67 | 30,72 / 7 |
| Chợ Bến Thành sau khi giảm thêm độ phức tạp của giỏ hàng và gia vị | 73,50 / 70 | 67,39 / 47 |

Tải máy khác nhau giữa các lượt. Chưa xác định được nguyên nhân các đoạn khựng ngắn và chưa thể kết luận việc giảm số mặt của mô hình đã loại bỏ các đoạn này. Năm địa điểm còn lại chưa đo lại ở đợt điều chỉnh này.
