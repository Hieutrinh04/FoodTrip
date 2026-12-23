# Chùa Cầu: cache ảnh mặt tiền khi mở lại — 13/12/2026

## Thay đổi

- Tách bộ vẽ mặt tiền sang `src/lib/facadeImages.js`. Ban ngày chỉ tạo ảnh màu; ảnh cửa sổ phát sáng được tạo khi vật liệu ban đêm yêu cầu.
- Lượt vào ban đêm chưa có cache vẫn vẽ hai kênh trong cùng một lượt, tránh nhân đôi vòng lặp vẽ. Chuyển ngày → đêm chỉ vẽ kênh phát sáng còn thiếu.
- Khi rời cảnh, chỉ lưu các ảnh đã thực sự tạo. Dọn tài nguyên không đọc getter phát sáng và không phát sinh canvas mới.
- Ảnh màu lấy lại từ cache được dùng nguyên đối tượng, không vẽ lại. Texture GPU vẫn được dựng lại và giải phóng theo vòng đời cảnh.
- Giữ nguyên kích thước ảnh, màu sắc, bộ sinh số ngẫu nhiên, độ chi tiết mô hình, mức DPR và giới hạn cache. Thiết bị yếu vẫn có trần payload CPU 6 MiB (ảnh 4 MiB + buffer 2 MiB), TTL 45 giây và xoá cache khi tab bị ẩn. Con số này không bao gồm toàn bộ bộ nhớ trình duyệt/GPU.

## Kiểm chứng

- Kiểm thử Node về cache, tài nguyên dùng chung, chuyển cảnh và DPR: 20/20 qua.
- So sánh điểm ảnh với bộ vẽ cũ được giữ độc lập trong fixture: 4 kiểu mặt tiền × 3 chiều cao, cả màu và phát sáng. Kiểm tra cả chuyển ngày → đêm và vào ban đêm từ đầu; yêu cầu sai khác tối đa bằng 0.
- Kiểm tra giao diện 375px/1280px: ngày/đêm, mượt/sắc nét, chuyển qua nhiều địa điểm, quay lại Chùa Cầu, mất WebGL và thử lại, dọn tài nguyên khi thoát.
- Oxlint các file thay đổi trong lượt này và production build thành công; `git diff --check` qua.

## Phương pháp đo

Hai build production E2E từ cùng nguồn, chỉ khác cờ `--facade-baseline` bật lại cách tạo đủ hai ảnh mặt tiền ngay từ đầu. Cùng DPR cố định 0,85 và giờ môi trường cố định. Mở Chùa Cầu, về trang chủ, đợi dọn Canvas 750ms rồi mở lại. Chạy tuần tự, backend giả lập, Chromium headless GPU phần mềm, gợi ý thiết bị 2 lõi/2 GB; không giả lập được phần cứng laptop/điện thoại thật.

Thời gian vào cảnh là đến cuối callback render đầu tiên, không phải thời điểm GPU hoàn tất hiển thị. Số callback trong 6 giây chỉ phản ánh thông lượng submit trên luồng chính, không phải FPS thực của màn hình. Một lượt cho mỗi tổ hợp, chưa phải kết quả thống kê trên thiết bị thật.

Dữ liệu gốc: `docs/performance/chua-cau-facade-20261213/`.

## Kết quả đo thực tế

| Chỉ số | Laptop trước → sau | Điện thoại trước → sau |
|---|---:|---:|
| Ảnh mặt tiền phải vẽ lại khi mở lại | 16 → 0 | 16 → 0 |
| Payload ảnh mặt tiền trong cache trước khi mở lại (MiB) | 1.969 → 1.688 | 1.969 → 1.688 |
| Thời gian đến callback render đầu tiên (ms) | 6051 → 5288 | 8531 → 12572 |
| Callback render trong 6 giây đầu | 8 → 8 | 20 → 15 |
| JS heap sau GC (MiB) | 27.74 → 27.80 | 26.97 → 26.93 |

DPR đầu vào đều 0,85; không có lỗi JavaScript trong bốn lượt đo. Cache ảnh tổng cộng giữ 26 mục sau tối ưu, so với 18 mục trước đó; riêng nhóm mặt tiền dùng 1.688 MiB thay cho 1.969 MiB. Bộ đếm vẽ xác nhận lượt quay lại không cần tạo lại ảnh mặt tiền. Trần nhóm mặt tiền vẫn là 2 MiB.

**Kết luận giới hạn:** loại bỏ được việc vẽ lại mặt tiền trong lượt quay lại đã đo, giảm payload cache thực tế khoảng 288 KiB và giảm một nửa số kênh ảnh mặt tiền được tạo trong cảnh ban ngày. Không giảm chi tiết cảnh hoặc tăng trần bộ nhớ. Chưa có bằng chứng về tăng FPS: laptop giữ nguyên 8 callback/6 giây; điện thoại giảm từ 20 xuống 15 và thời gian mở lại tăng trong cặp đo này. Không coi kết quả laptop nhanh hơn là một cam kết tốc độ chung, cũng không coi việc giảm ảnh phải vẽ là bằng chứng toàn cảnh đã mượt hơn. Cần đo tiếp trên thiết bị thật và tách chi phí dựng scene/driver trước khi kết luận về thời gian mở lại/FPS.
