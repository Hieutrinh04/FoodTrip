# Cache và cập nhật cảnh khi quay lại Chùa Cầu — 12/12/2026

## Thay đổi được giữ

1. Cache hình học ưu tiên vùng gần điểm xuất hiện đã định trong cảnh, tính theo khoảng cách tới mép bounding sphere. Công trình chính có ưu tiên cao hơn cảnh nền cùng vùng; các nhóm ở xa không còn đẩy phần quan trọng ra chỉ vì được dựng sau. Các mục cùng ưu tiên vẫn loại theo FIFO, vẫn hết hạn sau 45 giây. Cache ảnh không truyền ưu tiên nên giữ cách chọn FIFO cũ.
2. Thêm các ranh giới `memo` cho thế giới, phố cổ, mặt đất, mô hình công trình và sân vườn. Các hook lấy renderer chỉ đăng ký những tham chiếu cần dùng (`gl`, `scene`, `clock`, `camera`), thay vì theo dõi toàn bộ viewport/DPR. Đổi độ phân giải/kích thước không cần tạo lại JSX của cả phố cổ. Props thật và context chất lượng/ánh sáng vẫn cập nhật bình thường; chuyển động tiếp tục chạy qua `useFrame`.
3. Không đổi hình học, màu, texture, số đèn, mô hình hoặc camera trong đợt này. Không giữ thêm thế giới/geometry/texture GPU cũ. Cache vẫn chỉ giữ payload CPU; trần trên thiết bị yếu vẫn **2 MiB buffer + 4 MiB ảnh = 6 MiB**, không kéo dài TTL.

Mã chính: `sceneBufferPriority.js`, `warmSceneCache.js`, `StaticBatch.jsx`, `PlaceScene.jsx`.

## Đo trước/sau

Build production E2E riêng, backend mock, Chromium headless/GPU phần mềm; gợi ý 2 CPU/2 GB, **không throttle CPU/mạng**. Viewport laptop 1280×900 và điện thoại 375×900; DPR cố định khoảng .85, thời gian hoạt cảnh cố định 12 giây ở cả hai bản. Tuyến: **Chùa Cầu → Chùa Một Cột → Chùa Cầu**. Đây là kiểm tra trình duyệt mô phỏng, chưa phải phép đo trên điện thoại hay GPU tích hợp thật.

| Chỉ số khi quay lại Chùa Cầu | Laptop trước → sau | Điện thoại trước → sau |
| --- | --- | --- |
| Số batch lấy được từ cache | 0 → 15 | 0 → 15 |
| Payload dùng lại | 0 → 575.712 byte (~562 KiB) | 0 → 575.712 byte (~562 KiB) |
| Tới cuối callback render đầu | 3,889 → 5,100 giây | 1,941 → 2,143 giây |
| JS heap sau GC | 28,99 → 28,83 MiB | 28,17 → 27,95 MiB |
| Lượt vẽ main framebuffer | 321 → 321 | 203 → 203 |
| Tam giác main framebuffer | 256.782 → 256.782 | 174.776 → 174.776 |

Kết quả xác nhận cache thực sự dùng lại được dữ liệu mà bản cũ mất sau khi ghé cảnh khác. **Chưa chứng minh rút ngắn thời gian tổng**: các lượt cuối ở cả hai viewport vẫn chậm hơn baseline. Không quy số cache hit thành mức tăng tốc hay FPS. Các lần đo có độ dao động lớn: bản chỉ thay cache trước khi thêm ranh giới render ghi nhận quay lại 3,879 giây ở laptop và 3,149 giây ở điện thoại. Không chọn riêng lượt nhanh nhất để báo cáo.

Lượt mở đầu ghi nhận heap giảm khoảng 2 MiB (laptop 29,28 → 27,20 MiB; điện thoại 28,33 → 26,24 MiB), còn lượt quay lại chỉ giảm nhẹ như bảng. Không gọi đây là mức giảm tổng RAM/VRAM: heap sau GC không đo đỉnh cấp phát, bộ nhớ native canvas hoặc driver. Số byte cache là ước tính payload, không bao gồm overhead JS.

Thời gian đo là cuối callback CPU gửi lệnh render, **không phải GPU hoàn tất hoặc pixel xuất hiện**. Số lượt vẽ/tam giác chỉ của main framebuffer. Probe cache đo việc lấy lại buffer/merge, không tính toàn bộ dựng JSX, shader, upload texture hay công việc GPU. Cả hai bản dùng một WebGL context và không ghi nhận lỗi JavaScript trong các lượt đo.

Dữ liệu: [laptop trước](performance/chua-cau-revisit-20261212/laptop-before.json), [laptop sau](performance/chua-cau-revisit-20261212/laptop-final.json), [điện thoại trước](performance/chua-cau-revisit-20261212/mobile-before.json), [điện thoại sau](performance/chua-cau-revisit-20261212/mobile-final.json), [laptop chỉ thay cache](performance/chua-cau-revisit-20261212/laptop-cache-only.json), [điện thoại chỉ thay cache](performance/chua-cau-revisit-20261212/mobile-cache-only.json).

## Kiểm chứng

- 23 kiểm thử Node đã qua: xếp hạng vùng xuất hiện, chống các nhóm xa làm tràn cache, FIFO khi bằng ưu tiên, hết hạn, thay thế, giới hạn byte, khôi phục buffer, hình học và thu hồi tài nguyên.
- Hai kiểm tra UI 375px/1280px đã qua. Mỗi lượt ghé Chùa Cầu hai lần qua các cảnh khác, giữ một Canvas, đặt lại vị trí/điều khiển, dừng worker chỉ dẫn, giới hạn cache hình học 2 MiB và khôi phục sau mất WebGL.
- Kiểm tra UI đếm trực tiếp số lần hàm tạo nhà được React gọi: giảm chiều cao viewport 40px rồi khôi phục không tăng bộ đếm, trong khi renderer vẫn tiếp tục gửi frame. Đây là kiểm chứng tránh dựng lại cảnh tĩnh, không phải phép đo FPS.
- Kiểm tra UI bổ sung trên laptop về ngày/đêm, Mượt/Chi tiết, buffer normal 16 bit và thu hồi pool đèn lồng đã qua. Tổng cộng **3 kiểm tra UI** đã qua. Đã xem ảnh cảnh sau thay đổi.
- Build production và lint đã qua; lint còn cảnh báo có sẵn ở `bao-cao/slide-bao-ve/apply_theme.js:43`.

## Tái chạy

```powershell
node scripts/build-walk-startup.mjs --fixed-dpr --cache-probe --priority-baseline --static-render-baseline --out=test-results/revisit-before
node scripts/build-walk-startup.mjs --fixed-dpr --cache-probe --out=test-results/revisit-after
node scripts/benchmark-walk-startup.mjs --dir=test-results/revisit-before --direct --width=1280 --sequence=chua-cau,chua-mot-cot,chua-cau --output=test-results/revisit-before.json
node scripts/benchmark-walk-startup.mjs --dir=test-results/revisit-after --direct --width=1280 --sequence=chua-cau,chua-mot-cot,chua-cau --output=test-results/revisit-after.json
# Lặp phép đo với --width=375 và tên output khác để kiểm tra giao diện điện thoại.
npx playwright test --config=e2e/playwright.ui.config.js walkSwitch.spec.js --workers=1
npx playwright test --config=e2e/playwright.ui.config.js chuaCauAssets.spec.js --project=1280px --workers=1
```
