# Quay lại Chùa Cầu và 6 giây đầu — 12/12/2026

## Thay đổi

- Đèn lồng và mái tĩnh tạo cây đối tượng Three trực tiếp, React chỉ quản lý vị trí và props của cả cụm. Giữ mesh, vật liệu, shadow, UV và hình dáng; không thêm shader instancing. Dùng chung hình học đơn vị của chi tiết cong/đỉnh mái, thay đổi kích thước bằng transform. Kiểm thử đối chiếu tessellation, UV và vị trí/normal ở nhiều tỉ lệ, sai số dưới 1e-6.
- Tạo texture nước bằng ImageData: một lần cập nhật mỗi map thay cho 65.536 ô `fillRect`. Browser đối chiếu màu lệch tối đa 1/255 mỗi kênh, relief trùng byte. Map không được yêu cầu không cấp phát ImageData. Đo painter kèm đọc pixel trong một lượt browser: **199,9 → 16,2 ms**; đây là thời gian tạo bitmap, không phải thời gian vào toàn cảnh.
- Lưu tối đa **8 hồ sơ DPR đã đo**, theo địa điểm/ánh sáng/thời tiết, thời hạn **10 phút**. Chỉ vài con số trong sessionStorage của tab, không giữ Canvas/mesh/texture. Khi mở Canvas mới hoặc quay lại cảnh, dùng ngay mức không cao hơn mức hiện tại và mức đã đo. Chế độ **Chi tiết** bỏ qua hồ sơ này. Trình duyệt chặn storage thì dùng bộ nhớ trong phiên Canvas.
- Sửa lấy mẫu tải nặng: khung >1 giây xen kẽ khung rất chậm không còn liên tục xoá bộ đếm, làm bộ điều chỉnh không bao giờ giảm tải. Khung khỏe hoặc khoảng phục hồi xoá burst; vẫn bỏ qua khựng đơn lẻ. Giữ các mức sàn .7/.55 và quy tắc hồi phục có sẵn.
- Vật liệu/hình học mái sở hữu riêng được thu hồi khi thay đổi hoặc rời cảnh; hình học dùng chung trả GPU buffer/listener khi lease 3D cuối kết thúc. Trần **cache payload CPU vẫn 6 MiB** trên máy yếu, TTL cache cảnh vẫn 45 giây. Hồ sơ DPR không phải cache tài nguyên 3D.

Mã chính: `kit.jsx`, `lanternGroup.js`, `roofGroup.js`, `walkPrimitiveGeometry.js`, `waterTexturePixels.js`, `walkRenderHistory.js`, `walkControls.js`, `PlaceScene.jsx`, `WalkFirstFrame.jsx`.

## Đo cùng độ phân giải: giảm cấp phát khi dựng cảnh

Build production E2E riêng trước/sau; Chromium headless/GPU phần mềm, gợi ý 2 CPU/2 GB, backend mock, không throttle CPU/mạng. Cả hai dùng DPR khoảng .85 và thời gian hoạt cảnh cố định 12 giây. Chùa Cầu → Chùa Một Cột → Chùa Cầu; giữ W/touch trong 6 giây đầu sau khi quay lại. Bản trước khôi phục cây React và painter nước cũ bằng build transform; vẫn có các tối ưu cache trước đợt này.

| Lượt quay lại | Laptop 1280px trước → sau | Điện thoại 375px trước → sau |
| --- | --- | --- |
| Tới cuối callback render đầu | 1,890 → 2,071 s | 1,648 → 1,414 s |
| Callback render trong 6 giây đầu | 14 → 12 | 47 → 43 |
| JS heap sau GC ở cuối lượt đo | 28,73 → 26,32 MiB | 28,76 → 26,38 MiB |

Heap giảm khoảng **2,4 MiB** ở cả hai viewport. Lượt điện thoại mở nhanh hơn, laptop chậm hơn; số callback chưa tăng khi giữ DPR cố định. Không kết luận tăng tốc tổng hoặc FPS từ cặp đo này. Heap không phải tổng RAM/VRAM hay đỉnh cấp phát; hình học dùng chung còn giảm các mảng source nhưng không cộng ước lượng đó vào mức heap.

## Đo chính sách nhớ DPR: mở lại sau khi rời 3D

Hai bản đều dùng các source tối ưu ở trên và cùng sampler đã sửa. Bản đối chứng bỏ đọc hồ sơ DPR. Mỗi lượt: mở Chùa Cầu, để tự đo 10 giây, về trang chủ, đợi Canvas cũ tháo xong, rồi mở lại Chùa Cầu và gửi thao tác di chuyển. Không cố định DPR trong phép đo này.

| Chỉ số | Laptop trước → sau | Điện thoại trước → sau |
| --- | --- | --- |
| DPR ở khung đầu | .85 → .55 | .85 → .55 |
| Tới cuối callback render đầu | 3,533 → 3,449 s | 3,155 → 3,486 s |
| Callback render trong 6 giây đầu | 12 → 25 | 45 → 83 |
| Khoảng RAF p95 | 653 → 307 ms | 151 → 79 ms |
| Gửi thao tác → gửi khung có chuyển động | 659 → 312 ms | 624 → 389 ms |

Đây là lợi ích của **khởi động ở DPR đã đo .55**, thay vì đợi điều chỉnh lại từ .85. Mô hình, texture và giới hạn chất lượng không bị giảm thêm, nhưng độ phân giải raster lúc bắt đầu khác nhau có chủ đích. Cả hai vẫn có thể hồi phục khi có headroom và người dùng vẫn chọn Chi tiết. Không mô tả đây là phép đo hai bản có ảnh raster giống hệt.

Các proxy độ mượt/phản hồi trong 6 giây đầu cải thiện ở cặp đo này. **Thời gian mở lại chưa cải thiện nhất quán ở cả hai viewport**; cần tiếp tục đo CPU/native/GPU trên máy thật. Callback/RAF không đo frame đã hiển thị hay GPU hoàn tất; độ trễ có cả CDP protocol. Thời gian mở là tới callback CPU gửi render, không phải pixel xuất hiện. Đây là số đơn lượt, không phải benchmark nhiều thiết bị.

## Kiểm chứng và dữ liệu

- 22 kiểm thử Node đã qua: cấu trúc native, vật liệu/transform, hình học mái, optional water maps, budget history, sampler, cache và dispose.
- 4 UI đã qua ở 375px/1280px: khôi phục mức đã lưu trước khung đầu trên Canvas mới, chuyển cảnh nhiều lần, điều khiển/worker được đặt lại, giới hạn cache, resize và phục hồi WebGL.
- 2 UI bổ sung đã qua: Mượt/Chi tiết và ngày/đêm, lựa chọn Chi tiết dùng DPR đầy đủ dù đã có hồ sơ .55, thu hồi pool đèn; đối chiếu pixel nước.
- Các lượt đo không có lỗi JavaScript. Build production/lint đã qua, còn cảnh báo lint có sẵn ở `bao-cao/slide-bao-ve/apply_theme.js:43`. Đã xem ảnh kiểm tra cảnh.

Dữ liệu gốc trong [thư mục kết quả](performance/chua-cau-entry-20261212/): `source-before/after-laptop/mobile.json` cho cùng DPR, `budget-before/after-laptop/mobile.json` cho chính sách đã đo; `water-bitmap.json` cho pixel/painter.

Tái chạy nguồn với cùng DPR:

```powershell
node scripts/build-walk-startup.mjs --fixed-dpr --settling-probe --cache-probe --entry-source-baseline --water-baseline --out=test-results/entry-before
node scripts/build-walk-startup.mjs --fixed-dpr --settling-probe --cache-probe --out=test-results/entry-after
node scripts/benchmark-walk-settling.mjs --dir=test-results/entry-before --scene=chua-cau --revisit --width=1280 --output=test-results/source-before.json
node scripts/benchmark-walk-settling.mjs --dir=test-results/entry-after --scene=chua-cau --revisit --width=1280 --output=test-results/source-after.json
```

Tái chạy chính sách DPR (lặp với `--width=375` và tên output riêng):

```powershell
node scripts/build-walk-startup.mjs --settling-probe --render-history-baseline --out=test-results/budget-before
node scripts/build-walk-startup.mjs --settling-probe --out=test-results/budget-after
node scripts/benchmark-walk-settling.mjs --dir=test-results/budget-before --scene=chua-cau --revisit --via-home --warm-ms=10000 --width=1280 --output=test-results/budget-before.json
node scripts/benchmark-walk-settling.mjs --dir=test-results/budget-after --scene=chua-cau --revisit --via-home --warm-ms=10000 --width=1280 --output=test-results/budget-after.json
```
