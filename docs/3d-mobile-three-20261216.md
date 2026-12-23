# Hiệu năng ba cảnh 3D trên khung điện thoại ngày 16/12/2026

Chromium chạy WebGL2 qua Intel Iris Plus và ANGLE D3D11 trên laptop. Khung 375 × 900, chế độ Mượt, chuyển động bật, ban ngày trời quang. CPU giảm tốc 4 lần khi đo. GPU và bộ nhớ vẫn là của laptop. Kết quả không đại diện cho mọi điện thoại.

Mỗi cảnh thử kéo camera, thu phóng từ trên cao rồi đi bộ bằng phím W đồng thời kéo camera. Mỗi lượt kéo 7,5 giây, bỏ 1,5 giây đầu. Đếm khung hình ứng dụng gửi cho WebGL. P95 là khoảng thời gian mà 95% khung hình không vượt quá. Chiều rộng phần 3D thay đổi tự động theo tải. Hai lượt sau dùng cùng mã nguồn và chạy độc lập.

| Địa điểm | Thao tác | FPS trước | FPS sau lượt 1 / 2 | P95 sau (ms) | Lệnh vẽ trước → sau 1 / 2 | Rộng sau (px) |
|---|---|---:|---:|---:|---:|---:|
| Ngọ Môn | Xoay toàn cảnh | 26.61 | 45.02 / 43.67 | 32 / 33 | 229 → 144 / 144 | 375 / 375 |
| Ngọ Môn | Đi bộ và xoay | 41.68 | 62.51 / 59.3 | 25 / 24 | 71 → 60 / 60 | 375 / 375 |
| Chùa Cầu | Xoay toàn cảnh | 27.67 | 45.44 / 42.24 | 36 / 52 | 243 → 139 / 139 | 375 / 375 |
| Chùa Cầu | Đi bộ và xoay | 39.8 | 45.23 / 46.86 | 34 / 31 | 106 → 89 / 89 | 375 / 375 |
| Chợ Bến Thành | Xoay toàn cảnh | 24.29 | 41.53 / 37.86 | 41 / 49 | 257 → 151 / 151 | 318 / 318 |
| Chợ Bến Thành | Đi bộ và xoay | 27.59 | 42.7 / 39.07 | 38 / 45 | 72 → 66 / 66 | 318 / 318 |

## Thay đổi

- Gộp các nhóm vật thể nhỏ dùng chung vật liệu khi tắt bóng đổ, giữ riêng các lớp trong suốt.
- Dùng chung ảnh mặt tiền cho các căn nhà, tách lớp cửa sổ sáng về đêm.
- Giảm mật độ lưới mái dãy nhà nền ở Huế và Hội An. Giữ nguyên kiến trúc chính.
- Đơn giản hóa người ngồi xe trên đường ngoài, bỏ qua cập nhật các nhóm chi tiết đã ẩn.

## Lệnh đo trên Windows

```powershell
$env:ORBIT_GPU="1"
$env:ORBIT_PERF="1"
$env:ORBIT_WALK="1"
$env:ORBIT_CPU="4"
$env:ORBIT_ONLY="ngo-mon-hue,chua-cau,cho-ben-thanh"
$env:ORBIT_SHOT="threeRepeat"
node_modules/.bin/playwright.cmd test --config e2e/playwright.ui.config.js walkOrbitPerf.spec.js --project=375px
```
