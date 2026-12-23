# Chuyển cảnh và bộ nhớ 3D — 12/12/2026

## Thay đổi được giữ lại

- Máy có dấu hiệu cấu hình yếu dùng tối đa **6 MiB payload cache CPU**: 4 MiB ảnh màu/facade và 2 MiB buffer hình học. Trước đây hai cache có tổng mức trần 8 MiB. Máy không có dấu hiệu yếu giữ trần 8 MiB. Đây là giới hạn payload được ước tính, không phải tổng RAM/VRAM hoặc JS heap của ứng dụng.
- Giữ ngân sách ảnh vì vẽ lại ảnh mái/sàn/facade tốn thời gian; giảm một nửa ngân sách buffer hình học trên máy yếu. Cache ngắn hạn 45 giây, vẫn tự xoá khi ẩn trang/pagehide và không giữ renderer, mesh hoặc vật liệu/GPU object trong cache.
- Bộ đếm byte theo nhóm thay các mảng tạm khi tính lại ngân sách. Một đợt cất nhiều payload không liên tục huỷ/tạo lại timer: kiểm thử 100 buffer dùng một lần lập lịch, thay vì lập lại sau mỗi buffer. Không có ý nói bản cũ giữ 100 timer đồng thời.
- Vật liệu của thế giới cũ vẫn giữ quyền sở hữu shader tới khung đầu của cảnh mới. Sau khi xác nhận đã chuyển thế giới, bỏ tham chiếu texture cũ trên vật liệu và dictionary uniform đã refresh của renderer. Không xoá program hoặc properties của vật liệu lúc này; shader vẫn có thể tái dùng.
- Việc bỏ texture chỉ diễn ra sau chuyển cảnh thật. Không bỏ texture ngay trong effect cleanup, vì React StrictMode có thể chạy lại effect và tái dùng nguồn cũ. Dictionary uniform bên ngoài không bị sửa tại chỗ. Vật liệu nhân vật dùng chung vẫn được bảo vệ bởi quy trình dispose hiện có.
- Giữ đường chuyển trực tiếp và một Canvas/WebGL context. Đã thử nhường thêm RAF/task và chuyển dựng cảnh sang transition; không giữ các thay đổi này vì một số lượt chuyển chậm hơn. Cũng không giữ mức cache 4 MiB tổng vì làm hụt cache ảnh ở vài cảnh.

Không giảm hình học, texture hoặc thêm một lần hạ chất lượng 3D trong đợt này. Chính sách DPR thích nghi từ lần tối ưu trước được giữ nguyên.

Mã chính: `walkWarmBudget.js`, `warmSceneCache.js`, `warmSceneBuffers.js`, `warmSceneImages.js`, `walkMaterialRetirement.js`, `PlaceScene.jsx`.

## Phép đo trước–sau

Build production riêng trước và sau; Chromium headless/SwiftShader, backend mock, gợi ý 2 CPU/2 GB; không giới hạn CPU hoặc mạng. Mỗi cấu hình là một lượt đi Chùa Một Cột → Chợ Bến Thành → Chùa Cầu → Chùa Một Cột. Đọc bộ nhớ sau GC. Các số đơn lượt chỉ là kết quả quan sát, chưa phải thống kê nhiều thiết bị thật.

| Lượt chuyển | Điện thoại 375px: trước → sau | Laptop 1280px: trước → sau |
| --- | --- | --- |
| Sang Chợ Bến Thành | 3,224 → 2,044 giây | 6,717 → 3,822 giây |
| Sang Chùa Cầu | 2,875 → 1,747 giây | 4,107 → 4,288 giây |
| Quay lại Chùa Một Cột | 1,372 → 1,367 giây | 2,159 → 2,043 giây |

Lượt Chùa Cầu trên laptop chưa cải thiện thời gian tổng; không kết luận mọi cảnh đều nhanh hơn. Lượt quay lại trên điện thoại gần như ngang nhau. Toàn bộ các lượt đo dùng một context và không ghi nhận lỗi JavaScript. DPR tại từng mốc trước/sau tương ứng giống nhau trong các lượt cuối; laptop được thuật toán có sẵn điều chỉnh xuống .7/.55, điện thoại khoảng .848.

| Chỉ số bộ nhớ | Trước → sau |
| --- | --- |
| Mức trần payload cache trên máy yếu | 8 → 6 MiB |
| JS heap lớn nhất trong các mốc đo điện thoại | 33,44 → 33,04 MiB |
| JS heap lớn nhất trong các mốc đo laptop | 35,42 → 34,69 MiB |
| JS heap sau rời 3D, điện thoại | 13,49 → 13,43 MiB |
| JS heap sau rời 3D, laptop | 13,64 → 13,66 MiB |

Không quy mức giảm trần cache 25% thành mức giảm tổng RAM 25%. JS heap giảm ít trong đợt đo; số sau thoát gần như ngang nhau. Heap sau GC không đo đỉnh cấp phát trong lúc chuyển, RAM native canvas, texture GPU hoặc bộ nhớ driver. Các payload ảnh/array và tham chiếu texture cũ cần được đánh giá riêng với số heap.

Các long task lớn nhất quan sát ở bước sang Chợ Bến Thành giảm từ 1.679 xuống 1.168 ms trên khung điện thoại và 2.325 xuống 1.264 ms trên laptop. Đây là task được quan sát trong cửa sổ probe, chưa chứng minh mức giật/FPS trên máy thật; vẫn còn task dài cần tiếp tục xử lý.

Dữ liệu gốc: [điện thoại trước](performance/walk-switch-20261212/before.json), [điện thoại sau](performance/walk-switch-20261212/final.json), [laptop trước](performance/walk-switch-20261212/laptop-before.json), [laptop sau](performance/walk-switch-20261212/laptop-final.json).

`firstFrameSubmittedMs` là thời gian callback renderer hoàn tất gửi khung đầu, không xác nhận GPU đã hoàn tất/ảnh đã tới màn hình. Harness tính cả thời gian đổi route. Các task có thể kéo dài ngoài cửa sổ startup; tổng task không phải tổng thời gian bị chặn chính xác trong cửa sổ đó.

## Kiểm chứng

- 20 kiểm thử Node đạt: giới hạn cache, TTL, eviction, timer, tham chiếu uniform, bảo vệ effect replay, giải phóng tài nguyên, giữ vật liệu nhân vật, hàng đợi nâng mô hình và khôi phục nguồn batching.
- Build production đạt. Lint không có lỗi; chỉ còn cảnh báo có sẵn ở file tài liệu slide `bao-cao/slide-bao-ve/apply_theme.js`.
- 2/2 bài UI ở 375px và 1280px đạt: chuyển nhiều địa điểm vẫn cùng Canvas, worker chỉ đường cũ bị dừng, vị trí/điều khiển đặt lại, số geometry/texture khi quay về không tăng vượt ngưỡng, mất context và thử lại.
- Sửa một bước của bài UI cho giao diện rộng: bản đồ nhỏ có thể đã mở sẵn, chỉ bấm mở nếu điểm cần chọn chưa hiển thị.

Harness: `node scripts/benchmark-walk-startup.mjs --dir=<production-e2e-build> --direct --width=375|1280 --output=<report.json>`. Các chế độ build so sánh tắt cache đã được cập nhật để vẫn tắt cả cấu hình ngân sách singleton mới.

Chưa triển khai hosting hoặc push Git trong đợt này. Không thay đổi máy chủ/DB.
