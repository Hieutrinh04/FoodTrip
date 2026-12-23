# Tối ưu tham quan 3D — 12/12/2026

Đã tối ưu chế độ Mượt, kiểm tra bằng build production trước–sau. Không dùng lại số 4 FPS của bài đo development/CPU 4x để so sánh với các kết quả mới.

## Thay đổi

1. **Giảm phép chiếu sáng và số nhóm vẽ phù hợp.** Bề mặt nhám không có texture ở gần dùng ánh sáng Lambert trong chế độ Mượt. Sàn/mái có texture ở gần giữ shader gốc; kính, kim loại, relief và custom shader không bị thay thế. Các bề mặt đã chuyển sang cùng shader không còn bị tách nhóm chỉ vì roughness khác nhau. Hình học, UV và màu sơn được giữ.
2. **Bỏ việc tính lại ma trận của mảnh nguồn đã gộp và ẩn.** Chỉ bỏ qua leaf không có con; không tháo đối tượng khỏi cây React hoặc tác động tới con động. Khi kết thúc batching, khôi phục trạng thái hiển thị và hàm cập nhật trước đó.
3. **Chia lượt nâng mô hình NPC.** Cảnh có một hàng đợi chung, nhường ít nhất 4,5 giây đầu sau khi sẵn sàng; tạm ngừng lúc đang di chuyển/xoay camera, chờ ngừng thao tác ít nhất 500 ms, rồi nâng từng mô hình cách nhau ít nhất 750 ms. Mô hình cũ vẫn hiển thị và di chuyển trong lúc chờ. Chuyển cảnh/unmount huỷ việc đang chờ. Nhân vật chính vẫn dùng rig của mình, không bị đưa vào hàng đợi.
4. **Ngân sách pixel cho GPU rất yếu.** Mức sàn thông thường vẫn 0,7. Khi nhịp khung liên tục dưới 18 FPS hoặc gặp nhiều khung chậm trên một giây, chế độ Mượt được phép xuống tới 0,55. Khi có dư hiệu năng đủ lâu, tăng dần trở lại. Chỉ giảm framebuffer 3D; HUD, chữ và nút vẫn theo độ phân giải DOM. Có đánh đổi độ nét ở mức khẩn cấp, không xoá công trình/cây/nội thất để đạt FPS. Chế độ chi tiết cao giữ đường dựng hình đầy đủ.

Mã chính:

- `src/components/explore3d/StaticBatch.jsx`
- `src/lib/staticBatchPolicy.js`, `src/lib/sceneryMaterial.js`
- `src/lib/walkDetailQueue.js`, `src/components/explore3d/parts.jsx`
- `src/components/explore3d/PlaceScene.jsx`, `SurfaceDetailContext.js`
- `src/lib/walkControls.js`

## Phép đo production

Cùng cảnh Chùa Một Cột; Chromium headless/SwiftShader, gợi ý thiết bị 2 CPU/2 GB, chế độ Mượt, backend mock; không giới hạn CPU/mạng trong các lượt so sánh này. Laptop dùng 1280×900 và bàn phím; điện thoại dùng 375×900 và touch. Mỗi ô là một lượt đo, chưa phải thống kê nhiều thiết bị/lượt lặp. Chính sách DPR thích nghi là một phần của tối ưu, không giữ độ phân giải framebuffer bằng nhau giữa hai bản.

| Chỉ số | Laptop trước → sau | Điện thoại trước → sau |
| --- | --- | --- |
| Gửi khung đầu tiên sau khi mở trang | 7,86 → 5,10 giây | 8,67 → 6,49 giây |
| Số khung đã gửi trong 6 giây đầu | 6 → 12 | 25 → 26 |
| Độ trễ input đến mô phỏng di chuyển | 2.054 → 562 ms | 797 → 645 ms |
| Nhịp gửi khung sau khi ổn định | 2,48 → 3,48 khung/giây | 4,91 → 6,90 khung/giây |

Nhịp khung ổn định tăng khoảng 40% trong hai cấu hình đo. Con số tuyệt đối vẫn thấp vì đây là GPU phần mềm, chưa đạt mục tiêu mượt trong môi trường này. Không suy ra điện thoại/laptop thật đạt cùng FPS hoặc đã đạt 30/60 FPS.

`firstFrameAtMs` là thời điểm callback render hoàn tất gửi lệnh, chưa xác nhận GPU hoàn tất/ảnh tới màn hình. `steady.submittedFps` là throughput của callback render, không phải FPS hiển thị đo bằng phần cứng. Độ trễ input bao gồm độ trễ giao thức CDP; heap là JS heap sau GC, không phải tổng RAM/VRAM. Các lượt trung gian được dùng để phát hiện shader variant mới làm startup chậm; bảng chỉ ghi bản đầu và bản cuối đã chọn sau khi điều chỉnh.

Dữ liệu gốc:

- [Laptop trước](performance/walk-optimization-20261212/laptop-before.json), [laptop sau](performance/walk-optimization-20261212/laptop-final.json).
- [Điện thoại trước](performance/walk-optimization-20261212/mobile-before.json), [điện thoại sau](performance/walk-optimization-20261212/mobile-final.json).

Harness: `scripts/build-walk-startup.mjs --settling-probe --out=<build>` và `scripts/benchmark-walk-settling.mjs --dir=<build> --width=375|1280 --output=<report.json>`. Harness mới hỗ trợ `--cpu=1..6`, lấy thêm cửa sổ ổn định sau 8 giây chờ và ảnh kiểm tra bằng `--screenshot`. Giữ build đầu làm baseline trước khi sửa, không so hai lượt cùng source đã tối ưu.

## Kiểm chứng và giới hạn

- 25 kiểm thử Node đạt: nhóm vật liệu không làm trộn texture/kim loại; giữ/khôi phục ma trận; lịch nâng NPC và huỷ việc khi rời cảnh; sàn DPR thông thường/khẩn cấp và phục hồi; UV/normal/index; shader warmup, cache và giải phóng scene.
- 4/4 kiểm thử UI đạt: camera máy tính, touch/chạy/dừng/pinch, mất focus, bố cục xoay ngang và chuyển Mượt/Chi tiết. Ảnh production đã kiểm tra trực quan: công trình, mặt sàn, cây, đồ vật và nhân vật vẫn hiện.
- Build production đạt; lint không có lỗi, còn cảnh báo có sẵn trong file tài liệu slide `bao-cao/slide-bao-ve/apply_theme.js`.
- Cần đo tiếp build production trên điện thoại/laptop GPU thật, mạng chậm và các cảnh đông hơn; các số trên không đại diện mọi địa điểm hoặc mọi thời tiết. Không có thay đổi máy chủ/DB hoặc triển khai hosting trong đợt tối ưu này.
