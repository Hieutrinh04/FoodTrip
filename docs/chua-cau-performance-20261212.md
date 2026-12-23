# Tối ưu Chùa Cầu trên laptop — 12/12/2026

## Thay đổi

- Đèn lồng dùng chung hình học và vật liệu nguồn theo kích thước, độ chi tiết, màu và độ phát sáng. Giữ nguyên hình dạng, số đèn, vị trí và màu sắc. Nhóm đèn không tự dispose tài nguyên dùng chung khi đổi chất lượng/ánh sáng; vòng đời thế giới và `sceneAssets` chịu trách nhiệm thu hồi.
- Chỉ mái nhà nền Hội An ở chế độ **Ưu tiên mượt** dùng lưới 16×12 thay cho 32×24, viền mái 12 thay cho 24 đoạn. Điểm lấy mẫu nằm trên cùng hàm cong; kích thước, sống mái, góc và mép mái giữ nguyên. Lưới vỏ mái giảm hơn 70% tam giác.
- Tách hai mặt vật liệu của mái nền thành hai mesh có một vật liệu để `StaticBatch` gộp các mái cùng nhóm. Giữ đầy đủ tam giác, normal và UV của lưới đã chọn; không bỏ mặt dưới mái.
- **Mái chính Chùa Cầu và chế độ Ưu tiên chi tiết giữ lưới đầy đủ.** Texture, phố cổ, thuyền, cảnh quan và nhân vật vẫn hiện diện.
- Thu hồi buffer mái bị thay khi đổi chất lượng trong cùng thế giới, đồng thời tôn trọng cơ chế giữ shader tới khung đầu của cảnh mới. Đổi namespace cache mái nền để không lấy nhầm buffer cũ. Không tăng trần cache 6 MiB trên thiết bị yếu.

Mã chính: `kit.jsx`, `parts.jsx`, `lanternAssets.js`, `roofMaterialSurfaces.js`, `landmarkGeometry.js`, `walkSceneryGeometry.js`, `PlaceScene.jsx`.

## Đo trước/sau

Build production tách biệt, backend mock; Chromium headless/GPU phần mềm, viewport 1280×900, gợi ý 2 CPU/2 GB. Không throttle CPU/mạng. Chế độ mượt/ban ngày, DPR cố định .85 và thời gian hoạt cảnh cố định 12 giây ở cả hai bản. Tuyến đo: Chùa Một Cột → Chùa Cầu → Chùa Một Cột → Chùa Cầu. Bản trước dùng transform khi build để khôi phục đèn chưa chia sẻ và mái nền đầy đủ; không sửa ngược mã làm việc.

| Chỉ số Chùa Cầu | Trước | Sau |
| --- | ---: | ---: |
| Chuyển sang cảnh, đến cuối callback render đầu | 5,193 s | 4,307 s |
| Quay lại cảnh, đến cuối callback render đầu | 6,532 s | 4,994 s |
| Lượt vẽ main framebuffer trong callback render đầu | 435 | 321 |
| Tam giác main framebuffer trong callback render đầu | 448.830 | 256.782 |
| JS heap sau GC, lượt đầu | 34,52 MiB | 28,39 MiB |
| JS heap sau GC, quay lại | 35,14 MiB | 29,13 MiB |
| Long task lớn nhất trong cửa sổ lượt đầu | 1.518 ms | 999 ms |
| Long task lớn nhất trong cửa sổ quay lại | 2.298 ms | 1.277 ms |

Số lượt vẽ giảm **26,2%**, tam giác main pass giảm **42,8%**, heap giảm khoảng **6 MiB / 17–18%** trong cặp đo này. Cả hai bản dùng một WebGL context, không ghi nhận lỗi JavaScript. Sau rời 3D, heap hai bản gần như ngang nhau (~13,5 MiB).

Thời gian trên đo **CPU callback đã gửi lệnh render**, không đo GPU hoàn thành hay pixel xuất hiện trên màn hình. Lượt vẽ/tam giác không gồm shadow map và các framebuffer chuẩn bị. JS heap không phải tổng RAM/VRAM; không quy số này thành mức tiết kiệm bộ nhớ GPU.

Một lượt khác của bản sau cho 4,784 s / 3,839 s, heap 28,47 / 29,12 MiB. Các lần lặp bản trước đó cũng dao động lớn, nên chưa kết luận tốc độ tăng cố định trên mọi laptop hoặc FPS thực tế. Cần đo GPU tích hợp thật để xác nhận cảm nhận di chuyển; số geometry/draw và bộ nhớ là bằng chứng ổn định hơn các con số thời gian đơn lượt.

Dữ liệu gốc: [trước](performance/chua-cau-20261212/before.json), [sau](performance/chua-cau-20261212/after.json), [lượt sau bổ sung](performance/chua-cau-20261212/after-additional.json), [lặp baseline trước đó](performance/chua-cau-20261212/baseline-variability.json).

## Kiểm chứng

- 26 kiểm thử Node về hình học, tách mặt mái, chia sẻ đèn lồng, dispose, batching, vật liệu và giới hạn cache đã qua.
- Build production thành công. Lint không có lỗi; còn cảnh báo có sẵn ở `bao-cao/slide-bao-ve/apply_theme.js:43`.
- Hai kiểm tra giao diện laptop 1280px đã qua: mượt/chi tiết, ngày/đêm, chuyển địa điểm trên cùng Canvas, đặt lại điều khiển, dọn tài nguyên và khôi phục sau mất WebGL. Tài nguyên đèn lồng không bị dispose khi đổi chế độ; pool về 0 sau thoát 3D. Đã xem ảnh ngày/đêm và ảnh trước/sau.

Tái chạy:

```powershell
node scripts/build-walk-startup.mjs --fixed-dpr --lantern-baseline --roof-baseline --out=test-results/chua-cau-before
node scripts/build-walk-startup.mjs --fixed-dpr --out=test-results/chua-cau-after
node scripts/benchmark-walk-startup.mjs --dir=test-results/chua-cau-before --direct --width=1280 --sequence=chua-mot-cot,chua-cau,chua-mot-cot,chua-cau --output=test-results/chua-cau-before.json
node scripts/benchmark-walk-startup.mjs --dir=test-results/chua-cau-after --direct --width=1280 --sequence=chua-mot-cot,chua-cau,chua-mot-cot,chua-cau --output=test-results/chua-cau-after.json
npx playwright test --config=e2e/playwright.ui.config.js chuaCauAssets.spec.js walkSwitch.spec.js --project=1280px --workers=1
```

## Bổ sung: giảm dung lượng buffer cảnh nền

`mergeStaticGeometry` hỗ trợ normal `Int16Array` chuẩn hoá, được bật riêng cho batch cảnh nền ở chế độ Mượt. WebGL giải mã chúng về khoảng [-1, 1] trước khi tính ánh sáng. Buffer normal giảm một nửa; không lượng tử hoá vị trí, màu hay UV. Sai số mỗi thành phần so với normal float nhỏ hơn 1/32767; mô hình chính và chế độ Chi tiết vẫn dùng normal float. Cache key phân biệt định dạng, còn metadata `normalized` và kiểu typed array được giữ nguyên khi khôi phục buffer.

Không tạo thêm buffer float trung gian để nén: ghi trực tiếp vào mảng Int16 cuối cùng. Ngân sách cache trên thiết bị yếu vẫn là 6 MiB tổng. Kiểm thử xác nhận hai payload nén có thể cùng nằm trong mức trần mà trước đó chỉ chứa được một payload float trong tình huống kiểm thử; không suy ra mọi lượt quay lại đều cache hit hoặc nhanh hơn.

Cặp đo bổ sung dùng cùng cấu hình production/mock/GPU phần mềm, viewport 1280×900, DPR .85 và thời gian cảnh 12 giây như trên. Tuyến đo lần này: **Chùa Cầu → Chùa Một Cột → Chùa Cầu**. Cả hai bản đã có tối ưu mái/đèn lồng; `--normal-baseline` chỉ tắt nén normal để so sánh riêng thay đổi này.

| Chỉ số Chùa Cầu | Normal float | Normal 16 bit |
| --- | ---: | ---: |
| Payload buffer đỉnh/chỉ số được cấp qua WebGL | 9.988.692 byte (9,526 MiB) | 9.031.170 byte (8,613 MiB) |
| Mở cảnh đầu, đến cuối callback render đầu | 6,083 s | 4,811 s |
| Quay lại, đến cuối callback render đầu | 4,151 s | 4,341 s |
| Lượt vẽ main framebuffer | 321 | 321 |
| Tam giác main framebuffer | 256.782 | 256.782 |

Giảm **957.522 byte (~0,91 MiB / 9,6%)** payload buffer trong cả hai lần vào Chùa Cầu. Bộ đếm benchmark theo dõi `bufferData`/`deleteBuffer` cho buffer đỉnh và chỉ số; không tính texture, render target, căn chỉnh hoặc bản sao nội bộ driver, nên **không phải tổng VRAM**. JS heap không giảm trong đợt này: lượt đầu 29,09 → 29,25 MiB, quay lại 28,90 → 28,96 MiB. Cần phân biệt payload typed array/native với JS heap.

Lượt mở đầu nhanh hơn trong cặp đo, nhưng lượt quay lại chậm hơn khoảng 0,19 giây. Không kết luận tăng tốc quay lại hoặc tăng FPS từ các số đơn lượt này. Không tăng thời gian giữ cache, không giảm số chi tiết hay độ phân giải để tạo lợi thế khi đo. Một Canvas/WebGL context và không lỗi JavaScript trong cả hai bản.

Dữ liệu: [normal float](performance/chua-cau-20261212/normal-before.json), [normal 16 bit](performance/chua-cau-20261212/normal-after.json).

Kiểm chứng bổ sung: 24 kiểm thử Node đã qua, gồm sai số normal sau biến đổi không đồng đều/đối xứng, buffer không đổi vị trí/màu/UV, khôi phục cache và raycast. Ba kiểm tra giao diện đã qua: hai ở laptop 1280px (ngày/đêm, đổi chất lượng, chuyển cảnh, thu hồi tài nguyên và khôi phục WebGL) và một ở điện thoại 375px (chuyển cảnh, điều khiển được đặt lại, không tràn ngang và khôi phục WebGL). Test laptop kiểm tra trực tiếp WebGL đã dùng thuộc tính SHORT chuẩn hoá. Đã xem ảnh ngày/đêm. Build production thành công; lint không có lỗi, chỉ còn cảnh báo có sẵn nêu ở phần trên.

Tái đo riêng thay đổi normal:

```powershell
node scripts/build-walk-startup.mjs --fixed-dpr --normal-baseline --out=test-results/normal-before
node scripts/build-walk-startup.mjs --fixed-dpr --out=test-results/normal-after
node scripts/benchmark-walk-startup.mjs --dir=test-results/normal-before --direct --width=1280 --sequence=chua-cau,chua-mot-cot,chua-cau --output=test-results/normal-before.json
node scripts/benchmark-walk-startup.mjs --dir=test-results/normal-after --direct --width=1280 --sequence=chua-cau,chua-mot-cot,chua-cau --output=test-results/normal-after.json
```
